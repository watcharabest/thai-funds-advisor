from datetime import date, timedelta
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import httpx

from app.core.config import Settings, get_settings
from app.main import app
from app.services.ingest import ingest_nav_history, sync_funds_master
from app.services.metrics import compute_nav_metrics
from app.services.sec_client import SECClient


class _FakeQuery:
    def __init__(self, db: "_FakeSupabase", table_name: str) -> None:
        self._db = db
        self._table = table_name
        self._filters: dict[str, object] = {}
        self._in_filters: dict[str, set[object]] = {}
        self._upsert_rows: list[dict] | None = None

    def select(self, _cols: str) -> "_FakeQuery":
        return self

    def eq(self, col: str, val: object) -> "_FakeQuery":
        self._filters[col] = val
        return self

    def in_(self, col: str, vals: list[object]) -> "_FakeQuery":
        self._in_filters[col] = set(vals)
        return self

    def order(self, _col: str) -> "_FakeQuery":
        return self

    def upsert(self, rows: list[dict], on_conflict: str = "") -> "_FakeQuery":
        self._upsert_rows = rows
        return self

    def execute(self) -> object:
        if self._upsert_rows is not None:
            self._db.upserts.append((self._table, list(self._upsert_rows)))
            return type("Resp", (), {"data": self._upsert_rows})()

        rows = list(self._db.tables.get(self._table, []))
        for col, val in self._filters.items():
            rows = [r for r in rows if r.get(col) == val]
        for col, vals in self._in_filters.items():
            rows = [r for r in rows if r.get(col) in vals]
        return type("Resp", (), {"data": rows})()


class _FakeSupabase:
    def __init__(self, tables: dict[str, list[dict]]) -> None:
        self.tables = tables
        self.upserts: list[tuple[str, list[dict]]] = []

    def table(self, name: str) -> _FakeQuery:
        return _FakeQuery(self, name)


class TestStep2Ingest(unittest.TestCase):
    def test_compute_nav_metrics_basic_and_windows(self) -> None:
        start = date(2026, 1, 1)
        points = [(start + timedelta(days=i), 10.0 + i * 0.1) for i in range(95)]
        rows = compute_nav_metrics("TEST-FUND", points)

        self.assertEqual(len(rows), 95)
        self.assertIsNone(rows[0]["daily_pct_change"])
        self.assertIsNone(rows[28]["ma_30"])
        self.assertIsNotNone(rows[29]["ma_30"])
        self.assertIsNotNone(rows[29]["z_score"])
        self.assertIsNone(rows[88]["ma_90"])
        self.assertIsNotNone(rows[89]["ma_90"])
        self.assertIsNotNone(rows[89]["rsi_14"])
        self.assertIsNotNone(rows[89]["macd_line"])
        self.assertIsNotNone(rows[89]["macd_signal"])
        self.assertIsNotNone(rows[89]["macd_histogram"])
        self.assertIsNotNone(rows[89]["bb_pct_b"])

        flat_points = [(start + timedelta(days=i), 10.0) for i in range(35)]
        flat_rows = compute_nav_metrics("FLAT-FUND", flat_points)
        self.assertEqual(flat_rows[30]["ma_30"], 10.0)
        self.assertIsNone(flat_rows[30]["z_score"])

    def test_sec_client_v2_pagination_headers_and_429_retry(self) -> None:
        attempts = {"nav_calls": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            self.assertEqual(
                request.headers.get("Ocp-Apim-Subscription-Key"), "test-key"
            )
            if request.url.path == "/v2/fund/general-info/amcs":
                cursor = request.url.params.get("next_cursor")
                if not cursor:
                    return httpx.Response(
                        200,
                        json={
                            "next_cursor": "c2",
                            "items": [{"unique_id": "AMC1"}],
                        },
                    )
                return httpx.Response(
                    200,
                    json={"next_cursor": "", "items": [{"unique_id": "AMC2"}]},
                )

            if request.url.path == "/v2/fund/daily-info/nav":
                attempts["nav_calls"] += 1
                if attempts["nav_calls"] == 1:
                    return httpx.Response(429, headers={"Retry-After": "Wed, 01 Dec 2026 09:00:00 GMT"})
                return httpx.Response(
                    200,
                    json={
                        "next_cursor": "",
                        "items": [
                            {
                                "proj_id": "P001",
                                "nav_date": "2026-11-28",
                                "fund_class_name": "B",
                                "last_val": 99.0,
                            },
                            {
                                "proj_id": "P001",
                                "nav_date": "2026-11-28",
                                "fund_class_name": "main",
                                "last_val": 12.3456,
                            },
                        ],
                    },
                )

            return httpx.Response(404)

        transport = httpx.MockTransport(handler)
        with SECClient("test-key", min_interval_sec=0.0, transport=transport) as sec:
            amcs = sec.list_amcs()
            self.assertEqual([a["unique_id"] for a in amcs], ["AMC1", "AMC2"])

            navs = sec.get_nav_history("P001", date(2026, 11, 25), date(2026, 11, 30))
            self.assertEqual(navs, [(date(2026, 11, 28), 12.3456)])
            self.assertEqual(attempts["nav_calls"], 2)

    def test_sync_funds_master_v2_single_class_dedup(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            self.assertEqual(request.url.path, "/v2/fund/general-info/profiles")
            self.assertEqual(request.url.params.get("fund_status"), "Registered")
            return httpx.Response(
                200,
                json={
                    "next_cursor": "",
                    "items": [
                        {
                            "proj_id": "P1",
                            "proj_abbr_name": "K-GOLD-B",
                            "proj_name_en": "K Gold B",
                            "unique_id": "AMC1",
                            "fund_status": "Registered",
                            "fund_class_name": "B",
                        },
                        {
                            "proj_id": "P1",
                            "proj_abbr_name": "K-GOLD-A",
                            "proj_name_en": "K Gold A",
                            "unique_id": "AMC1",
                            "fund_status": "Registered",
                            "fund_class_name": "main",
                        },
                        {
                            "proj_id": "P2",
                            "proj_abbr_name": "OLD-FUND",
                            "unique_id": "AMC1",
                            "fund_status": "Liquidated",
                            "fund_class_name": "main",
                        },
                    ],
                },
            )

        db = _FakeSupabase({})
        with SECClient(
            "test-key", min_interval_sec=0.0, transport=httpx.MockTransport(handler)
        ) as sec:
            summary = sync_funds_master(sec, db, dry_run=False)
            self.assertEqual(summary["funds_found"], 1)
            self.assertEqual(summary["upserted"], 1)
            _, rows = db.upserts[0]
            self.assertEqual(rows[0]["fund_code"], "K-GOLD-A")
            self.assertEqual(rows[0]["sec_proj_id"], "P1")
            self.assertEqual(rows[0]["amc_id"], "AMC1")

    def test_ingest_nav_history_v2_range_and_dry_run(self) -> None:
        seen_params: list[dict[str, str]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen_params.append(dict(request.url.params))
            return httpx.Response(
                200,
                json={
                    "next_cursor": "",
                    "items": [
                        {
                            "proj_id": "P_KGOLD",
                            "nav_date": "2026-11-30",
                            "fund_class_name": "main",
                            "last_val": 11.0,
                        }
                    ],
                },
            )

        tables = {
            "user_funds": [{"fund_code": "K-GOLD", "is_active": True}],
            "funds_master": [{"fund_code": "K-GOLD", "sec_proj_id": "P_KGOLD"}],
            "fund_nav_history": [
                {"fund_code": "K-GOLD", "nav_date": "2026-11-27", "nav_value": 10.0}
            ],
        }
        db = _FakeSupabase(tables)
        transport = httpx.MockTransport(handler)

        with SECClient("test-key", min_interval_sec=0.0, transport=transport) as sec:
            dry = ingest_nav_history(
                sec, db, backfill_days=5, end_date=date(2026, 11, 30), dry_run=True
            )
            self.assertEqual(dry["fetched_navs"], 1)
            self.assertEqual(dry["upserted_rows"], 0)
            self.assertEqual(len(db.upserts), 0)
            self.assertEqual(seen_params[0]["start_nav_date"], "2026-11-28")
            self.assertEqual(seen_params[0]["end_nav_date"], "2026-11-30")

            live = ingest_nav_history(
                sec, db, backfill_days=5, end_date=date(2026, 11, 30), dry_run=False
            )
            self.assertEqual(live["fetched_navs"], 1)
            self.assertEqual(live["upserted_rows"], 1)
            table_name, rows = db.upserts[0]
            self.assertEqual(table_name, "fund_nav_history")
            self.assertEqual(rows[0]["nav_date"], "2026-11-30")
            self.assertEqual(rows[0]["daily_pct_change"], 10.0)

    def test_jobs_ingest_nav_endpoint_and_cron_secret(self) -> None:
        app.dependency_overrides[get_settings] = lambda: Settings(
            supabase_url="https://example.supabase.co",
            supabase_service_role_key="service-key",
            sec_api_key="sec-key",
            cron_secret="secret-123",
        )
        try:
            client = TestClient(app)
            unauth = client.post("/jobs/ingest-nav", json={"dry_run": True})
            self.assertEqual(unauth.status_code, 401)

            with (
                patch("app.routers.jobs.get_supabase_admin", return_value=object()),
                patch(
                    "app.routers.jobs.ingest_nav_history",
                    return_value={
                        "funds_processed": 1,
                        "fetched_navs": 0,
                        "upserted_rows": 0,
                        "dry_run": True,
                    },
                ),
            ):
                ok = client.post(
                    "/jobs/ingest-nav",
                    headers={"X-Cron-Secret": "secret-123"},
                    json={"dry_run": True},
                )
                self.assertEqual(ok.status_code, 200)
                self.assertEqual(ok.json()["status"], "ok")
        finally:
            app.dependency_overrides.clear()

    def test_sync_fund_endpoint_queues_background_task(self) -> None:
        from types import SimpleNamespace
        from app.core.config import Settings, get_settings
        from app.main import app

        class _Q:
            def __init__(self, rows): self._rows = rows
            def select(self, *_a): return self
            def eq(self, *_a): return self
            def order(self, *_a, **_kw): return self
            def limit(self, *_a): return self
            def execute(self): return SimpleNamespace(data=self._rows)

        class _DB:
            def table(self, name):
                if name == "funds_master":
                    return _Q([{"fund_code": "K-USA", "sec_proj_id": "M0123_2560"}])
                return _Q([])

        db = _DB()
        app.dependency_overrides[get_settings] = lambda: Settings(
            sec_api_key="sec", supabase_url="https://x.supabase.co", supabase_service_role_key="k"
        )
        try:
            client = TestClient(app)
            with (
                patch("app.routers.funds.get_supabase_admin", return_value=db),
                patch("app.routers.funds._sync_single_fund_task") as mock_task,
            ):
                resp = client.post("/api/funds/K-USA/sync")
                self.assertEqual(resp.status_code, 200)
                self.assertEqual(
                    resp.json(),
                    {"status": "syncing", "fund_code": "K-USA", "queued": True},
                )
                mock_task.assert_called_once()
        finally:
            app.dependency_overrides.clear()

    def test_select_preferred_fund_class_prioritizes_retail_a(self) -> None:
        from app.services.sec_client import select_preferred_fund_class

        self.assertEqual(
            select_preferred_fund_class(
                ["KFCYBER-I", "KFCYBER-A", "KFCYBER-SSF"], preferred_code="KFCYBER"
            ),
            "KFCYBER-A",
        )
        self.assertEqual(
            select_preferred_fund_class(
                ["KFCYBER-I", "KFCYBER-A"], preferred_code="KFCYBER-I"
            ),
            "KFCYBER-I",
        )
        self.assertEqual(
            select_preferred_fund_class(["KFCYBER-I", "KFCYBER-P", "KFCYBER-D"]),
            "KFCYBER-D",
        )
        self.assertEqual(
            select_preferred_fund_class(["main", "KFCYBER-A"]),
            "main",
        )
        self.assertEqual(select_preferred_fund_class(["SINGLE"]), "SINGLE")


if __name__ == "__main__":
    unittest.main()
