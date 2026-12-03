from datetime import date
import re
import time
from typing import Any

import httpx

_RETAIL_A_RE = re.compile(r"(?:^|[-\s])A(?:\([A-Z0-9]+\))?$", re.IGNORECASE)
_EXCLUDED_CLASS_RE = re.compile(
    r"(?:^|[-\s])(?:I|P|SSF|RMF|THAIESG|PVD)(?:\([A-Z0-9]+\))?$|RMF$|SSF$|PVD$",
    re.IGNORECASE,
)


def select_preferred_fund_class(
    classes: list[str], preferred_code: str | None = None
) -> str | None:
    """Pick retail accumulation (-A) over institutional (-I/-P) when no 'main' class."""
    unique: list[str] = []
    seen: set[str] = set()
    for raw in classes:
        c = str(raw or "").strip()
        if c and c not in seen:
            seen.add(c)
            unique.append(c)

    if not unique:
        return None
    if len(unique) == 1:
        return unique[0]

    if preferred_code:
        pref_norm = preferred_code.strip().lower()
        for c in unique:
            if c.lower() == pref_norm:
                return c

    for c in unique:
        if c.lower() == "main":
            return c

    for c in unique:
        if _RETAIL_A_RE.search(c) and not _EXCLUDED_CLASS_RE.search(c):
            return c

    for c in unique:
        if not _EXCLUDED_CLASS_RE.search(c):
            return c

    return unique[0]

SEC_BASE_URL = "https://api.sec.or.th"


class SECClient:
    """Minimal client for SEC Thailand Open Data API v2."""

    def __init__(
        self,
        api_key: str,
        timeout: float = 15.0,
        min_interval_sec: float = 0.15,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not api_key or api_key.startswith("your-"):
            raise RuntimeError("SEC_API_KEY must be set in .env")

        self._min_interval_sec = min_interval_sec
        self._last_request_at = 0.0
        self._client = httpx.Client(
            base_url=SEC_BASE_URL,
            headers={
                "Ocp-Apim-Subscription-Key": api_key,
                "Accept": "application/json",
            },
            timeout=timeout,
            transport=transport,
        )

    def __enter__(self) -> "SECClient":
        return self

    def __exit__(self, *args: object) -> None:
        self.close()

    def close(self) -> None:
        self._client.close()

    def _pace(self) -> None:
        if self._min_interval_sec <= 0:
            return
        elapsed = time.monotonic() - self._last_request_at
        if elapsed < self._min_interval_sec:
            time.sleep(self._min_interval_sec - elapsed)

    def _get_json(self, path: str, params: dict[str, Any] | None = None) -> Any:
        for attempt in range(2):
            self._pace()
            response = self._client.get(path, params=params)
            self._last_request_at = time.monotonic()

            if response.status_code in (204, 404):
                return None

            if response.status_code == 429 and attempt == 0:
                raw_retry = response.headers.get("Retry-After", "1.0")
                try:
                    retry_after = float(raw_retry)
                except ValueError:
                    retry_after = 1.0
                time.sleep(min(max(retry_after, 0.1), 5.0))
                continue

            response.raise_for_status()
            if not response.content:
                return None
            return response.json()

        return None

    def _get_paginated(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        page_size: int = 100,
    ) -> list[dict[str, Any]]:
        clamped_size = max(1, min(page_size, 100))
        base_params = {k: v for k, v in (params or {}).items() if v is not None}
        items: list[dict[str, Any]] = []
        seen_cursors: set[str] = set()
        cursor: str | None = None

        while True:
            query = {**base_params, "page_size": clamped_size}
            if cursor:
                query["next_cursor"] = cursor

            data = self._get_json(path, params=query)
            if not isinstance(data, dict):
                break

            page_items = data.get("items") or []
            if isinstance(page_items, list):
                items.extend(page_items)

            next_cursor = str(data.get("next_cursor") or "").strip()
            if not next_cursor or next_cursor in seen_cursors:
                break
            seen_cursors.add(next_cursor)
            cursor = next_cursor

        return items

    def list_amcs(self) -> list[dict[str, Any]]:
        return self._get_paginated("/v2/fund/general-info/amcs")

    def list_fund_profiles(
        self,
        amc_id: str | None = None,
        fund_status: str | None = "Registered",
        project_info: str | None = None,
    ) -> list[dict[str, Any]]:
        return self._get_paginated(
            "/v2/fund/general-info/profiles",
            params={
                "fund_status": fund_status,
                "company_info": amc_id,
                "project_info": project_info,
            },
        )

    def get_nav_records(
        self,
        proj_id: str,
        start_date: date,
        end_date: date,
        fund_class_name: str | None = None,
        preferred_code: str | None = None,
    ) -> list[dict[str, Any]]:
        items = self._get_paginated(
            "/v2/fund/daily-info/nav",
            params={
                "proj_id": proj_id,
                "start_nav_date": start_date.isoformat(),
                "end_nav_date": end_date.isoformat(),
                "fund_class_name": fund_class_name,
            },
        )
        if not items:
            return []

        target_class = fund_class_name
        if target_class is None:
            classes = [
                str(item["fund_class_name"]).strip()
                for item in items
                if item.get("fund_class_name")
            ]
            if classes:
                target_class = select_preferred_fund_class(
                    classes, preferred_code=preferred_code
                )

        records: list[dict[str, Any]] = []
        for item in items:
            if target_class is not None and item.get("fund_class_name"):
                if str(item["fund_class_name"]).strip() != target_class:
                    continue
            nav_date = item.get("nav_date")
            last_val = item.get("last_val")
            if nav_date and last_val is not None:
                records.append(
                    {
                        "nav_date": date.fromisoformat(str(nav_date)),
                        "nav_value": float(last_val),
                        "buy_price": (
                            float(item["buy_price"])
                            if item.get("buy_price") is not None
                            else None
                        ),
                        "sell_price": (
                            float(item["sell_price"])
                            if item.get("sell_price") is not None
                            else None
                        ),
                        "net_asset": (
                            float(item["net_asset"])
                            if item.get("net_asset") is not None
                            else None
                        ),
                    }
                )

        return records

    def get_nav_history(
        self,
        proj_id: str,
        start_date: date,
        end_date: date,
        fund_class_name: str | None = None,
    ) -> list[tuple[date, float]]:
        return [
            (rec["nav_date"], rec["nav_value"])
            for rec in self.get_nav_records(
                proj_id, start_date, end_date, fund_class_name=fund_class_name
            )
        ]

    def get_fund_enrichment(self, proj_id: str) -> dict[str, Any]:
        """Fetch latest risk_spectrum, dividend_policy, management_fee_pct, and top5_holdings."""
        result: dict[str, Any] = {
            "risk_spectrum": None,
            "dividend_policy": None,
            "management_fee_pct": None,
            "top5_holdings": [],
        }

        def _safe_items(path: str) -> list[dict[str, Any]]:
            try:
                data = self._get_json(path, params={"proj_id": proj_id, "latest": "true", "page_size": 20})
                items = (data or {}).get("items") if isinstance(data, dict) else []
                return items if isinstance(items, list) else []
            except httpx.HTTPError:
                return []

        risk_items = _safe_items("/v2/fund/factsheet/risk-spectrum")
        if risk_items:
            raw_rs = str(risk_items[0].get("risk_spectrum") or "").strip().upper()
            digits = "".join(ch for ch in raw_rs if ch.isdigit())
            if digits and 1 <= int(digits) <= 8:
                result["risk_spectrum"] = int(digits)

        div_items = _safe_items("/v2/fund/factsheet/dividend-policy")
        if div_items:
            pol = str(div_items[0].get("dividend_policy") or "").strip()
            if pol:
                result["dividend_policy"] = pol

        fee_items = _safe_items("/v2/fund/factsheet/fees")
        for fee in fee_items:
            desc = str(fee.get("fee_type_desc") or "").lower()
            if "การจัดการ" in desc or "management" in desc:
                val = fee.get("actual_value")
                if val is None:
                    val = fee.get("rate")
                if val is not None:
                    result["management_fee_pct"] = round(float(val), 3)
                break

        top5_items = _safe_items("/v2/fund/factsheet/top5-holdings")
        if top5_items:
            sorted_top5 = sorted(
                top5_items,
                key=lambda x: int(x.get("asset_seq") or 99),
            )
            result["top5_holdings"] = [
                {
                    "name": str(x.get("asset_name") or "").strip(),
                    "ratio": float(x["asset_ratio"]) if x.get("asset_ratio") is not None else None,
                }
                for x in sorted_top5[:5]
                if x.get("asset_name")
            ]

        return result
