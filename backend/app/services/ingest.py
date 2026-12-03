from datetime import date, timedelta
from typing import Any, Iterator

from app.services.metrics import compute_nav_metrics
from app.services.sec_client import SECClient

BATCH_SIZE = 500


def _chunked(
    items: list[dict[str, Any]], size: int = BATCH_SIZE
) -> Iterator[list[dict[str, Any]]]:
    for idx in range(0, len(items), size):
        yield items[idx : idx + size]


def sync_funds_master(
    sec: SECClient,
    db: Any,
    amc_ids: list[str] | None = None,
    dry_run: bool = False,
) -> dict[str, int]:
    """Sync active Registered funds from SEC v2 profiles API into funds_master."""
    if amc_ids is not None:
        raw_profiles: list[dict[str, Any]] = []
        for amc_id in amc_ids:
            raw_profiles.extend(
                sec.list_fund_profiles(amc_id=amc_id, fund_status="Registered")
            )
    else:
        raw_profiles = sec.list_fund_profiles(fund_status="Registered")

    by_proj: dict[str, dict[str, Any]] = {}
    for item in raw_profiles:
        status = item.get("fund_status")
        if status and status != "Registered":
            continue

        fund_code = str(item.get("proj_abbr_name") or "").strip()
        proj_id = str(item.get("proj_id") or "").strip()
        if not fund_code or not proj_id:
            continue

        fund_class = str(item.get("fund_class_name") or "").strip()
        existing = by_proj.get(proj_id)
        if existing is not None and existing.get("_fund_class") == "main":
            continue
        if existing is not None and fund_class != "main":
            continue

        fund_name_th = str(item.get("proj_name_th") or "").strip() or None
        fund_name = (
            item.get("proj_name_en")
            or fund_name_th
            or fund_code
        )
        by_proj[proj_id] = {
            "fund_code": fund_code,
            "sec_proj_id": proj_id,
            "amc_id": str(item.get("unique_id") or "").strip() or None,
            "fund_name": str(fund_name).strip(),
            "fund_name_th": fund_name_th,
            "aimc_category": str(item.get("policy_desc") or "").strip() or None,
            "tax_type": str(item.get("fund_class_tax_incentive_type") or "").strip()
            or None,
            "_fund_class": fund_class,
        }

    deduped_by_code: dict[str, dict[str, Any]] = {}
    for row in by_proj.values():
        row.pop("_fund_class", None)
        deduped_by_code[row["fund_code"]] = row

    records = list(deduped_by_code.values())
    upserted = 0
    if not dry_run and records:
        for chunk in _chunked(records):
            db.table("funds_master").upsert(chunk, on_conflict="fund_code").execute()
            upserted += len(chunk)

    amc_count = (
        len(amc_ids)
        if amc_ids is not None
        else len({r["amc_id"] for r in records if r.get("amc_id")})
    )
    return {
        "amc_count": amc_count,
        "funds_found": len(records),
        "upserted": upserted,
    }


def _resolve_target_funds(
    db: Any,
    fund_codes: list[str] | None,
) -> list[dict[str, str]]:
    if fund_codes:
        resp = (
            db.table("funds_master")
            .select("fund_code,sec_proj_id")
            .in_("fund_code", fund_codes)
            .execute()
        )
    else:
        watched_resp = (
            db.table("user_funds")
            .select("fund_code")
            .eq("is_active", True)
            .execute()
        )
        watched_codes = sorted(
            {row["fund_code"] for row in (watched_resp.data or []) if row.get("fund_code")}
        )
        if watched_codes:
            resp = (
                db.table("funds_master")
                .select("fund_code,sec_proj_id")
                .in_("fund_code", watched_codes)
                .execute()
            )
        else:
            resp = (
                db.table("funds_master")
                .select("fund_code,sec_proj_id")
                .execute()
            )

    return [
        {
            "fund_code": str(row["fund_code"]),
            "sec_proj_id": str(row["sec_proj_id"]),
        }
        for row in (resp.data or [])
        if row.get("fund_code") and row.get("sec_proj_id")
    ]


def enrich_funds_metadata(
    sec: SECClient,
    db: Any,
    fund_codes: list[str] | None = None,
    dry_run: bool = False,
) -> dict[str, int]:
    """Enrich target funds_master rows with risk, dividend, fee, and top5 holdings."""
    targets = _resolve_target_funds(db, fund_codes)
    enriched = 0

    for fund in targets:
        code = fund["fund_code"]
        proj_id = fund["sec_proj_id"]

        profile_updates: dict[str, Any] = {}
        for item in sec.list_fund_profiles(project_info=proj_id, fund_status="Registered"):
            if str(item.get("proj_id") or "").strip() == proj_id:
                profile_updates["aimc_category"] = (
                    str(item.get("policy_desc") or "").strip() or None
                )
                profile_updates["tax_type"] = (
                    str(item.get("fund_class_tax_incentive_type") or "").strip() or None
                )
                break

        factsheet = sec.get_fund_enrichment(proj_id)
        payload = {**profile_updates, **factsheet}

        if not dry_run:
            db.table("funds_master").update(payload).eq("fund_code", code).execute()
        enriched += 1

    return {"funds_enriched": enriched, "dry_run": int(dry_run)}


def ingest_nav_history(
    sec: SECClient,
    db: Any,
    fund_codes: list[str] | None = None,
    backfill_days: int = 120,
    end_date: date | None = None,
    dry_run: bool = False,
    force_recompute: bool = False,
) -> dict[str, Any]:
    """Fetch NAV range via SEC v2 API, compute rolling metrics, and batch-upsert."""
    targets = _resolve_target_funds(db, fund_codes)
    target_end = end_date or date.today()
    target_start = target_end - timedelta(days=backfill_days - 1)

    fetched_navs = 0
    upserted_rows = 0

    for fund in targets:
        code = fund["fund_code"]
        proj_id = fund["sec_proj_id"]

        existing_resp = (
            db.table("fund_nav_history")
            .select("nav_date,nav_value,buy_price,sell_price,net_asset")
            .eq("fund_code", code)
            .order("nav_date")
            .execute()
        )
        existing_points: dict[date, dict[str, Any]] = {}
        for row in existing_resp.data or []:
            if row.get("nav_date") and row.get("nav_value") is not None:
                d = date.fromisoformat(str(row["nav_date"]))
                existing_points[d] = {
                    "nav_date": d,
                    "nav_value": float(row["nav_value"]),
                    "buy_price": row.get("buy_price"),
                    "sell_price": row.get("sell_price"),
                    "net_asset": row.get("net_asset"),
                }

        if existing_points and not force_recompute:
            fetch_start = max(target_start, max(existing_points) + timedelta(days=1))
        else:
            fetch_start = target_start

        new_dates: set[date] = set()
        if fetch_start <= target_end:
            for rec in sec.get_nav_records(
                proj_id, fetch_start, target_end, preferred_code=code
            ):
                nav_day = rec["nav_date"]
                if nav_day not in existing_points:
                    new_dates.add(nav_day)
                    fetched_navs += 1
                elif force_recompute:
                    new_dates.add(nav_day)
                existing_points[nav_day] = rec

        if not new_dates and not force_recompute:
            continue

        if not existing_points:
            continue

        computed = compute_nav_metrics(code, list(existing_points.values()))
        if force_recompute:
            to_upsert = computed
        else:
            new_date_strs = {d.isoformat() for d in new_dates}
            to_upsert = [row for row in computed if row["nav_date"] in new_date_strs]

        if not dry_run and to_upsert:
            for chunk in _chunked(to_upsert):
                db.table("fund_nav_history").upsert(
                    chunk, on_conflict="fund_code,nav_date"
                ).execute()
                upserted_rows += len(chunk)

    return {
        "funds_processed": len(targets),
        "fetched_navs": fetched_navs,
        "upserted_rows": upserted_rows,
        "dry_run": dry_run,
    }
