import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings, get_settings
from app.main import app
from app.services.line_client import LinePushClient
from app.services.line_webhook import (
    NON_ADVISORY_NOTE,
    handle_link_code,
    handle_status_command,
)


class _FakeQuery:
    def __init__(self, db: "_FakeSupabase", table_name: str) -> None:
        self._db = db
        self._table = table_name
        self._filters: dict[str, object] = {}
        self._in_filters: dict[str, set[object]] = {}
        self._limit: int | None = None
        self._desc = False
        self._update_vals: dict[str, object] | None = None

    def select(self, _cols: str) -> "_FakeQuery":
        return self

    def eq(self, col: str, val: object) -> "_FakeQuery":
        self._filters[col] = val
        return self

    def in_(self, col: str, vals: list[object]) -> "_FakeQuery":
        self._in_filters[col] = set(vals)
        return self

    def order(self, _col: str, desc: bool = False) -> "_FakeQuery":
        self._desc = desc
        return self

    def limit(self, count: int) -> "_FakeQuery":
        self._limit = count
        return self

    def update(self, vals: dict[str, object]) -> "_FakeQuery":
        self._update_vals = vals
        return self

    def execute(self) -> object:
        rows = self._db.tables.get(self._table, [])
        matched = [
            r
            for r in rows
            if all(r.get(col) == val for col, val in self._filters.items())
            and all(r.get(col) in vals for col, vals in self._in_filters.items())
        ]
        if self._update_vals is not None:
            for r in matched:
                r.update(self._update_vals)
            return type("Resp", (), {"data": matched})()

        if self._desc:
            matched = list(reversed(matched))
        if self._limit is not None:
            matched = matched[: self._limit]
        return type("Resp", (), {"data": matched})()


class _FakeSupabase:
    def __init__(self, tables: dict[str, list[dict]]) -> None:
        self.tables = tables

    def table(self, name: str) -> _FakeQuery:
        return _FakeQuery(self, name)


def _sign(body: bytes, secret: str) -> str:
    digest = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).digest()
    return base64.b64encode(digest).decode("utf-8")


class TestStep4Webhooks(unittest.TestCase):
    def test_signature_validation_and_empty_ping(self) -> None:
        app.dependency_overrides[get_settings] = lambda: Settings(
            line_channel_secret="chan-secret",
            line_channel_access_token="chan-token",
        )
        try:
            client = TestClient(app)
            body = json.dumps({"events": []}).encode("utf-8")

            bad = client.post(
                "/webhooks/line",
                content=body,
                headers={"X-Line-Signature": "wrong"},
            )
            self.assertEqual(bad.status_code, 401)

            good = client.post(
                "/webhooks/line",
                content=body,
                headers={"X-Line-Signature": _sign(body, "chan-secret")},
            )
            self.assertEqual(good.status_code, 200)
            self.assertEqual(good.json(), {"status": "ok", "queued": 0})
        finally:
            app.dependency_overrides.clear()

    def test_link_code_valid_expired_used_and_invalid(self) -> None:
        now = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
        db = _FakeSupabase(
            {
                "user_profiles": [{"id": "u1", "line_user_id": None}],
                "line_link_codes": [
                    {
                        "code": "LINK-AB12CD",
                        "user_id": "u1",
                        "line_user_id": None,
                        "expires_at": (now + timedelta(minutes=10)).isoformat(),
                        "used_at": None,
                    },
                    {
                        "code": "LINK-EXP000",
                        "user_id": "u1",
                        "line_user_id": None,
                        "expires_at": (now - timedelta(minutes=1)).isoformat(),
                        "used_at": None,
                    },
                    {
                        "code": "LINK-USED00",
                        "user_id": "u1",
                        "line_user_id": "U_OLD",
                        "expires_at": (now + timedelta(minutes=10)).isoformat(),
                        "used_at": now.isoformat(),
                    },
                ],
            }
        )

        self.assertIn("ไม่พบ", handle_link_code(db, "U_NEW", "LINK-NONE00", now=now))
        self.assertIn("หมดอายุ", handle_link_code(db, "U_NEW", "LINK-EXP000", now=now))
        self.assertIn("ใช้งานแล้ว", handle_link_code(db, "U_NEW", "LINK-USED00", now=now))
        self.assertIsNone(db.tables["user_profiles"][0]["line_user_id"])

        ok_msg = handle_link_code(db, "U_NEW", "link-ab12cd", now=now)
        self.assertIn("สำเร็จ", ok_msg)
        self.assertEqual(db.tables["user_profiles"][0]["line_user_id"], "U_NEW")
        self.assertIsNotNone(db.tables["line_link_codes"][0]["used_at"])

    def test_relink_clears_previous_profile_binding(self) -> None:
        now = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
        db = _FakeSupabase(
            {
                "user_profiles": [
                    {"id": "u_old", "line_user_id": "U_SHARED"},
                    {"id": "u_new", "line_user_id": None},
                ],
                "line_link_codes": [
                    {
                        "code": "LINK-RELINK",
                        "user_id": "u_new",
                        "line_user_id": None,
                        "expires_at": (now + timedelta(minutes=10)).isoformat(),
                        "used_at": None,
                    }
                ],
            }
        )
        msg = handle_link_code(db, "U_SHARED", "LINK-RELINK", now=now)
        self.assertIn("สำเร็จ", msg)
        self.assertIsNone(db.tables["user_profiles"][0]["line_user_id"])
        self.assertEqual(db.tables["user_profiles"][1]["line_user_id"], "U_SHARED")

    def test_status_command_linked_and_unlinked(self) -> None:
        db = _FakeSupabase(
            {
                "user_profiles": [{"id": "u1", "line_user_id": "U_1"}],
                "user_funds": [
                    {"user_id": "u1", "fund_code": "K-GOLD", "is_active": True}
                ],
                "fund_nav_history": [
                    {
                        "fund_code": "K-GOLD",
                        "nav_date": "2026-11-30",
                        "nav_value": 12.34,
                        "daily_pct_change": 0.75,
                        "z_score": -2.15,
                    }
                ],
                "daily_briefs": [
                    {
                        "fund_code": "K-GOLD",
                        "brief_date": "2026-11-30",
                        "summary_3_lines": f"ปรับขึ้นตามทองคำ\n{NON_ADVISORY_NOTE}",
                        "sentiment": "Positive",
                    }
                ],
            }
        )

        unlinked = handle_status_command(db, "U_UNKNOWN")
        self.assertIn("LINK-XXXXXX", unlinked)

        linked = handle_status_command(db, "U_1")
        self.assertIn("K-GOLD", linked)
        self.assertIn("12.34", linked)
        self.assertIn("Z: -2.15", linked)
        self.assertIn("Positive", linked)
        self.assertEqual(linked.count(NON_ADVISORY_NOTE), 1)

    def test_webhook_end_to_end_reply(self) -> None:
        replies: list[tuple[str, dict]] = []

        def line_handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            replies.append((body["replyToken"], body["messages"][0]))
            return httpx.Response(200, json={})

        now = datetime.now(timezone.utc)
        db = _FakeSupabase(
            {
                "user_profiles": [{"id": "u1", "line_user_id": None}],
                "line_link_codes": [
                    {
                        "code": "LINK-XYZ123",
                        "user_id": "u1",
                        "line_user_id": None,
                        "expires_at": (now + timedelta(minutes=10)).isoformat(),
                        "used_at": None,
                    }
                ],
                "user_funds": [
                    {"user_id": "u1", "fund_code": "SCBSET", "is_active": True}
                ],
                "fund_nav_history": [
                    {
                        "fund_code": "SCBSET",
                        "nav_date": "2026-11-30",
                        "nav_value": 20.5,
                        "daily_pct_change": -0.25,
                    }
                ],
                "daily_briefs": [],
            }
        )

        app.dependency_overrides[get_settings] = lambda: Settings(
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service-key",
            line_channel_secret="chan-secret",
            line_channel_access_token="chan-token",
        )
        try:
            client = TestClient(app)
            payload = {
                "events": [
                    {
                        "type": "message",
                        "replyToken": "rt-1",
                        "source": {"userId": "U_USER"},
                        "message": {"type": "text", "text": "LINK-XYZ123"},
                    },
                    {
                        "type": "message",
                        "replyToken": "rt-2",
                        "source": {"userId": "U_USER"},
                        "message": {"type": "text", "text": "Summary"},
                    },
                    {
                        "type": "message",
                        "replyToken": "rt-3",
                        "source": {"userId": "U_USER"},
                        "message": {"type": "text", "text": "วิธีใช้"},
                    },
                ]
            }
            raw = json.dumps(payload).encode("utf-8")

            with (
                patch("app.routers.webhooks.get_supabase_admin", return_value=db),
                patch(
                    "app.routers.webhooks.LinePushClient",
                    return_value=LinePushClient(
                        "chan-token", transport=httpx.MockTransport(line_handler)
                    ),
                ),
            ):
                resp = client.post(
                    "/webhooks/line",
                    content=raw,
                    headers={"X-Line-Signature": _sign(raw, "chan-secret")},
                )
                self.assertEqual(resp.status_code, 200)
                self.assertEqual(resp.json(), {"status": "ok", "queued": 3})
                self.assertEqual(len(replies), 3)
                self.assertEqual(replies[0][0], "rt-1")
                self.assertIn("สำเร็จ", replies[0][1]["text"])
                self.assertEqual(replies[1][0], "rt-2")
                self.assertEqual(replies[1][1]["type"], "flex")
                self.assertIn("SCBSET", replies[1][1]["altText"])
                self.assertEqual(replies[1][1]["contents"]["type"], "bubble")
                self.assertEqual(replies[2][0], "rt-3")
                self.assertIn("คำสั่งที่ใช้งานได้", replies[2][1]["text"])
        finally:
            app.dependency_overrides.clear()

    def test_flex_bubble_confluence_and_daily_market_brief(self) -> None:
        from app.services.line_flex import build_fund_bubble

        bubble = build_fund_bubble(
            fund_code="K-FEQ",
            fund_name="K Flexible Equity Fund",
            nav={
                "nav_date": "2026-11-30",
                "nav_value": 10.1234,
                "daily_pct_change": -1.25,
                "ma_30": 10.5,
                "ma_90": 10.8,
                "z_score": -2.1,
                "rsi_14": 22.8,
                "bb_pct_b": -13.0,
                "drawdown_90d_pct": -8.4,
            },
            brief={"summary_3_lines": "ตลาดปรับตัวลง", "sentiment": "Negative"},
            dashboard_url="https://tfa.vercel.app/dashboard",
        )
        body_texts = [
            c.get("text", "")
            for c in bubble["body"]["contents"]
            if c.get("type") == "text"
        ]
        self.assertIn("RSI 22.8  |  %B -13%  |  3/3 Oversold", body_texts)
        self.assertIn("Daily Market Brief", body_texts)
        self.assertNotIn("AI Daily Brief", body_texts)
        self.assertEqual(
            bubble["footer"]["contents"][-1]["action"]["uri"],
            "https://tfa.vercel.app/dashboard",
        )


if __name__ == "__main__":
    unittest.main()
