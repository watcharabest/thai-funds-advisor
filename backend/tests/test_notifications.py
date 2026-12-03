from datetime import date
import json
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings, get_settings
from app.main import app
from app.services.brief_generator import BriefGenerator
from app.services.line_client import LinePushClient
from app.services.notifications import dispatch_notifications, generate_daily_briefs


class _FakeQuery:
    def __init__(self, db: "_FakeSupabase", table_name: str) -> None:
        self._db = db
        self._table = table_name
        self._filters: dict[str, object] = {}
        self._in_filters: dict[str, set[object]] = {}
        self._limit: int | None = None
        self._order_col: str | None = None
        self._desc = False
        self._upsert_rows: list[dict] | None = None

    def select(self, _cols: str) -> "_FakeQuery":
        return self

    def eq(self, col: str, val: object) -> "_FakeQuery":
        self._filters[col] = val
        return self

    def in_(self, col: str, vals: list[object]) -> "_FakeQuery":
        self._in_filters[col] = set(vals)
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeQuery":
        self._order_col = col
        self._desc = desc
        return self

    def limit(self, count: int) -> "_FakeQuery":
        self._limit = count
        return self

    def upsert(self, rows: dict | list[dict], on_conflict: str = "") -> "_FakeQuery":
        self._upsert_rows = rows if isinstance(rows, list) else [rows]
        return self

    def execute(self) -> object:
        if self._upsert_rows is not None:
            self._db.upserts.append((self._table, list(self._upsert_rows)))
            self._db.tables.setdefault(self._table, []).extend(self._upsert_rows)
            return type("Resp", (), {"data": self._upsert_rows})()

        rows = list(self._db.tables.get(self._table, []))
        for col, val in self._filters.items():
            rows = [r for r in rows if r.get(col) == val]
        for col, vals in self._in_filters.items():
            rows = [r for r in rows if r.get(col) in vals]
        if self._order_col:
            rows = sorted(
                rows,
                key=lambda r: str(r.get(self._order_col) or ""),
                reverse=self._desc,
            )
        elif self._desc:
            rows = list(reversed(rows))
        if self._limit is not None:
            rows = rows[: self._limit]
        return type("Resp", (), {"data": rows})()


class _FakeSupabase:
    def __init__(self, tables: dict[str, list[dict]]) -> None:
        self.tables = tables
        self.upserts: list[tuple[str, list[dict]]] = []

    def table(self, name: str) -> _FakeQuery:
        return _FakeQuery(self, name)


class TestStep3Notifications(unittest.TestCase):
    def test_brief_generator_gemini_primary(self) -> None:
        payload = {
            "summary_3_lines": "NAV ปรับขึ้นเล็กน้อย\nอยู่เหนือ MA30\nข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน",
            "sentiment": "Positive",
        }

        def handler(request: httpx.Request) -> httpx.Response:
            self.assertIn("gemini-3.5-flash-lite:generateContent", str(request.url))
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(payload)}]}}
                    ]
                },
            )

        with BriefGenerator(
            gemini_api_key="gem-key",
            groq_api_key="groq-key",
            retry_delay_sec=0.0,
            transport=httpx.MockTransport(handler),
        ) as gen:
            out = gen.generate_brief(
                {"fund_code": "K-GOLD", "fund_name": "K Gold"},
                {"nav_date": "2026-11-30", "nav_value": 12.5, "daily_pct_change": 0.8},
            )
            self.assertEqual(out.sentiment, "Positive")
            self.assertIn("NAV", out.summary_3_lines)

    def test_brief_generator_503_retry_and_gemini_fallback(self) -> None:
        payload = {
            "summary_3_lines": "NAV ปรับลง\nต่ำกว่า MA30\nข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน",
            "sentiment": "Negative",
        }
        calls: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            url = str(request.url)
            calls.append(url)
            if "gemini-3.5-flash-lite" in url:
                return httpx.Response(503)
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(payload)}]}}
                    ]
                },
            )

        with BriefGenerator(
            gemini_api_key="gem-key",
            retry_delay_sec=0.0,
            transport=httpx.MockTransport(handler),
        ) as gen:
            out = gen.generate_brief(
                {"fund_code": "K-FEQ", "fund_name": "K FEQ"},
                {"nav_date": "2026-11-30", "nav_value": 73.5, "daily_pct_change": -1.1},
            )
            self.assertEqual(out.sentiment, "Negative")
            self.assertEqual(len(calls), 3)
            self.assertIn("gemini-3.1-flash-lite", calls[2])

    def test_brief_generator_groq_fallback(self) -> None:
        payload = {
            "summary_3_lines": "NAV ทรงตัว\nใกล้เคียง MA30\nข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน",
            "sentiment": "Neutral",
        }

        def handler(request: httpx.Request) -> httpx.Response:
            if "generativelanguage.googleapis.com" in str(request.url):
                return httpx.Response(500)
            return httpx.Response(
                200,
                json={"choices": [{"message": {"content": json.dumps(payload)}}]},
            )

        with BriefGenerator(
            gemini_api_key="gem-key",
            groq_api_key="groq-key",
            retry_delay_sec=0.0,
            transport=httpx.MockTransport(handler),
        ) as gen:
            out = gen.generate_brief(
                {"fund_code": "SCBSET", "fund_name": "SCB SET"},
                {"nav_date": "2026-11-30", "nav_value": 20.0, "daily_pct_change": 0.0},
            )
            self.assertEqual(out.sentiment, "Neutral")

    def test_generate_daily_briefs_idempotent(self) -> None:
        db = _FakeSupabase(
            {
                "user_funds": [{"fund_code": "K-GOLD", "is_active": True}],
                "daily_briefs": [
                    {
                        "fund_code": "K-GOLD",
                        "brief_date": "2026-11-30",
                        "summary_3_lines": "existing",
                        "sentiment": "Neutral",
                    }
                ],
            }
        )

        def handler(_request: httpx.Request) -> httpx.Response:
            raise AssertionError("LLM should not be called for existing brief")

        with BriefGenerator(
            gemini_api_key="gem-key",
            transport=httpx.MockTransport(handler),
        ) as gen:
            summary = generate_daily_briefs(
                gen, db, brief_date=date(2026, 11, 30), dry_run=False
            )
            self.assertEqual(summary["skipped_existing"], 1)
            self.assertEqual(summary["generated"], 0)
            self.assertEqual(len(db.upserts), 0)

    def test_dispatch_notifications_alert_threshold_and_idempotency(self) -> None:
        pushed: list[tuple[str, str]] = []

        def line_handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            msg = body["messages"][0]
            pushed.append((body["to"], msg.get("altText") or msg.get("text", "")))
            return httpx.Response(200, json={})

        db = _FakeSupabase(
            {
                "user_funds": [
                    {
                        "user_id": "u1",
                        "fund_code": "K-GOLD",
                        "alert_nav_drop_pct": 1.5,
                        "is_active": True,
                    },
                    {
                        "user_id": "u1",
                        "fund_code": "SCBSET",
                        "alert_nav_drop_pct": 2.0,
                        "is_active": True,
                    },
                    {
                        "user_id": "u2-unlinked",
                        "fund_code": "K-GOLD",
                        "alert_nav_drop_pct": 1.0,
                        "is_active": True,
                    },
                ],
                "user_profiles": [
                    {"id": "u1", "line_user_id": "U_LINE_1"},
                    {"id": "u2-unlinked", "line_user_id": None},
                ],
                "fund_nav_history": [
                    {
                        "fund_code": "K-GOLD",
                        "nav_date": "2026-11-30",
                        "nav_value": 10.0,
                        "daily_pct_change": -2.1,
                    },
                    {
                        "fund_code": "SCBSET",
                        "nav_date": "2026-11-30",
                        "nav_value": 15.0,
                        "daily_pct_change": -0.5,
                    },
                ],
                "daily_briefs": [
                    {
                        "fund_code": "K-GOLD",
                        "brief_date": "2026-11-30",
                        "summary_3_lines": "brief k-gold",
                        "sentiment": "Negative",
                    },
                    {
                        "fund_code": "SCBSET",
                        "brief_date": "2026-11-30",
                        "summary_3_lines": "brief scbset",
                        "sentiment": "Neutral",
                    },
                ],
                "notification_logs": [],
            }
        )

        with LinePushClient(
            "line-token", transport=httpx.MockTransport(line_handler)
        ) as line:
            first = dispatch_notifications(
                line, db, sent_date=date(2026, 11, 30), dry_run=False
            )
            self.assertEqual(first["linked_users"], 1)
            self.assertEqual(first["alerts_sent"], 1)
            self.assertEqual(first["briefs_sent"], 2)
            self.assertEqual(len(pushed), 3)

            second = dispatch_notifications(
                line, db, sent_date=date(2026, 11, 30), dry_run=False
            )
            self.assertEqual(second["alerts_sent"], 0)
            self.assertEqual(second["briefs_sent"], 0)
            self.assertEqual(second["skipped_duplicate"], 3)
            self.assertEqual(len(pushed), 3)

    def test_dispatch_notifications_continues_on_push_error(self) -> None:
        def line_handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            if body["to"] == "U_FAIL":
                return httpx.Response(400, json={"message": "blocked"})
            return httpx.Response(200, json={})

        db = _FakeSupabase(
            {
                "user_funds": [
                    {"user_id": "u_fail", "fund_code": "K-GOLD", "alert_nav_drop_pct": None, "is_active": True},
                    {"user_id": "u_ok", "fund_code": "K-GOLD", "alert_nav_drop_pct": None, "is_active": True},
                ],
                "user_profiles": [
                    {"id": "u_fail", "line_user_id": "U_FAIL"},
                    {"id": "u_ok", "line_user_id": "U_OK"},
                ],
                "fund_nav_history": [
                    {"fund_code": "K-GOLD", "nav_date": "2026-11-30", "nav_value": 10.0, "daily_pct_change": 0.5}
                ],
                "daily_briefs": [
                    {"fund_code": "K-GOLD", "brief_date": "2026-11-30", "summary_3_lines": "brief", "sentiment": "Neutral"}
                ],
                "notification_logs": [],
            }
        )

        with LinePushClient(
            "line-token", transport=httpx.MockTransport(line_handler)
        ) as line:
            res = dispatch_notifications(
                line, db, sent_date=date(2026, 11, 30), dry_run=False
            )
            self.assertEqual(res["briefs_sent"], 1)
            self.assertEqual(res["errors"], 1)
            self.assertEqual(len(db.tables["notification_logs"]), 1)
            self.assertEqual(db.tables["notification_logs"][0]["user_id"], "u_ok")

    def test_jobs_dispatch_notifications_endpoint_and_cron_secret(self) -> None:
        app.dependency_overrides[get_settings] = lambda: Settings(
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service-key",
            gemini_api_key="gem-key",
            cron_secret="secret-123",
        )
        try:
            client = TestClient(app)
            unauth = client.post(
                "/jobs/dispatch-notifications", json={"dry_run": True}
            )
            self.assertEqual(unauth.status_code, 401)

            with (
                patch("app.routers.jobs.get_supabase_admin", return_value=object()),
                patch(
                    "app.routers.jobs.generate_daily_briefs",
                    return_value={"generated": 0},
                ),
                patch(
                    "app.routers.jobs.dispatch_notifications",
                    return_value={"alerts_sent": 0, "briefs_sent": 0},
                ),
            ):
                ok = client.post(
                    "/jobs/dispatch-notifications",
                    headers={"X-Cron-Secret": "secret-123"},
                    json={"dry_run": True},
                )
                self.assertEqual(ok.status_code, 200)
                self.assertEqual(ok.json()["status"], "ok")
        finally:
            app.dependency_overrides.clear()

    def test_generate_daily_briefs_skips_unchanged_nav_date(self) -> None:
        db = _FakeSupabase(
            {
                "user_funds": [{"fund_code": "LHQTUM", "is_active": True}],
                "funds_master": [
                    {"fund_code": "LHQTUM", "fund_name": "LH Quantum"}
                ],
                "fund_nav_history": [
                    {
                        "fund_code": "LHQTUM",
                        "nav_date": "2026-11-25",
                        "nav_value": 11.5123,
                        "daily_pct_change": 0.07,
                    }
                ],
                "daily_briefs": [
                    {
                        "fund_code": "LHQTUM",
                        "brief_date": "2026-12-01",
                        "nav_date": "2026-11-25",
                        "summary_3_lines": "old brief",
                        "sentiment": "Neutral",
                    }
                ],
            }
        )

        def handler(_request: httpx.Request) -> httpx.Response:
            raise AssertionError("LLM should not be called when nav_date is unchanged")

        with BriefGenerator(
            gemini_api_key="gem-key",
            transport=httpx.MockTransport(handler),
        ) as gen:
            summary = generate_daily_briefs(
                gen, db, brief_date=date(2026, 12, 3), dry_run=False
            )
            self.assertEqual(summary["skipped_stale"], 1)
            self.assertEqual(summary["generated"], 0)
            self.assertEqual(summary["upserted"], 0)

    def test_generate_daily_briefs_processes_backfilled_nav_date(self) -> None:
        payload = {
            "summary_3_lines": "NAV 2026-11-27\nฟื้นตัว\nข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน",
            "sentiment": "Positive",
        }
        db = _FakeSupabase(
            {
                "user_funds": [{"fund_code": "LHQTUM", "is_active": True}],
                "funds_master": [
                    {"fund_code": "LHQTUM", "fund_name": "LH Quantum"}
                ],
                "fund_nav_history": [
                    {
                        "fund_code": "LHQTUM",
                        "nav_date": "2026-11-25",
                        "nav_value": 11.5123,
                        "daily_pct_change": 0.07,
                    },
                    {
                        "fund_code": "LHQTUM",
                        "nav_date": "2026-11-27",
                        "nav_value": 11.8900,
                        "daily_pct_change": 3.28,
                    },
                ],
                "daily_briefs": [
                    {
                        "fund_code": "LHQTUM",
                        "brief_date": "2026-12-01",
                        "nav_date": "2026-11-25",
                        "summary_3_lines": "old brief",
                        "sentiment": "Neutral",
                    }
                ],
            }
        )

        def handler(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(payload)}]}}
                    ]
                },
            )

        with BriefGenerator(
            gemini_api_key="gem-key",
            transport=httpx.MockTransport(handler),
        ) as gen:
            summary = generate_daily_briefs(
                gen, db, brief_date=date(2026, 12, 3), dry_run=False
            )
            self.assertEqual(summary["skipped_stale"], 0)
            self.assertEqual(summary["generated"], 1)
            self.assertEqual(summary["upserted"], 1)
            self.assertEqual(db.upserts[0][1][0]["nav_date"], "2026-11-27")

    def test_dispatch_notifications_alert_skips_same_nav_date_and_sends_backfilled_nav_date(
        self,
    ) -> None:
        pushed: list[tuple[str, str]] = []

        def line_handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            msg = body["messages"][0]
            pushed.append((body["to"], msg.get("altText") or msg.get("text", "")))
            return httpx.Response(200, json={})

        db = _FakeSupabase(
            {
                "user_funds": [
                    {
                        "user_id": "u1",
                        "fund_code": "LHQTUM",
                        "alert_nav_drop_pct": 1.5,
                        "is_active": True,
                    }
                ],
                "user_profiles": [{"id": "u1", "line_user_id": "U_LINE_1"}],
                "fund_nav_history": [
                    {
                        "fund_code": "LHQTUM",
                        "nav_date": "2026-11-25",
                        "nav_value": 11.5123,
                        "daily_pct_change": -2.5,
                    }
                ],
                "daily_briefs": [],
                "notification_logs": [
                    {
                        "user_id": "u1",
                        "fund_code": "LHQTUM",
                        "notif_type": "ALERT_DROP",
                        "sent_date": "2026-12-01",
                        "nav_date": "2026-11-25",
                    }
                ],
            }
        )

        with LinePushClient(
            "line-token", transport=httpx.MockTransport(line_handler)
        ) as line:
            same = dispatch_notifications(
                line, db, sent_date=date(2026, 12, 3), dry_run=False
            )
            self.assertEqual(same["alerts_sent"], 0)
            self.assertEqual(same["skipped_duplicate"], 1)
            self.assertEqual(len(pushed), 0)

            db.tables["fund_nav_history"].append(
                {
                    "fund_code": "LHQTUM",
                    "nav_date": "2026-11-27",
                    "nav_value": 11.2000,
                    "daily_pct_change": -2.5,
                }
            )
            backfilled = dispatch_notifications(
                line, db, sent_date=date(2026, 12, 3), dry_run=False
            )
            self.assertEqual(backfilled["alerts_sent"], 1)
            self.assertEqual(len(pushed), 1)
            self.assertEqual(db.tables["notification_logs"][-1]["nav_date"], "2026-11-27")


if __name__ == "__main__":
    unittest.main()
