from datetime import date
from typing import Any

import httpx

from app.services.brief_generator import BriefGenerator
from app.services.ingest import BATCH_SIZE, _chunked
from app.services.line_client import LinePushClient
from app.services.line_flex import (
    build_alert_flex_message,
    build_fund_bubble,
    build_watchlist_flex_message,
)


def generate_daily_briefs(
    brief_gen: BriefGenerator,
    db: Any,
    brief_date: date | None = None,
    fund_codes: list[str] | None = None,
    dry_run: bool = False,
    force: bool = False,
) -> dict[str, Any]:
    """Generate and upsert daily AI briefs for active watched funds (idempotent per day)."""
    target_date = brief_date or date.today()
    date_str = target_date.isoformat()

    if fund_codes:
        target_codes = sorted({c.strip() for c in fund_codes if c.strip()})
    else:
        watched_resp = (
            db.table("user_funds")
            .select("fund_code")
            .eq("is_active", True)
            .execute()
        )
        target_codes = sorted(
            {row["fund_code"] for row in (watched_resp.data or []) if row.get("fund_code")}
        )

    if not target_codes:
        return {
            "brief_date": date_str,
            "target_funds": 0,
            "skipped_existing": 0,
            "generated": 0,
            "upserted": 0,
            "dry_run": dry_run,
        }

    existing_codes: set[str] = set()
    if not force:
        existing_resp = (
            db.table("daily_briefs")
            .select("fund_code")
            .eq("brief_date", date_str)
            .in_("fund_code", target_codes)
            .execute()
        )
        existing_codes = {
            row["fund_code"] for row in (existing_resp.data or []) if row.get("fund_code")
        }
    pending_codes = [c for c in target_codes if c not in existing_codes]

    if not pending_codes:
        return {
            "brief_date": date_str,
            "target_funds": len(target_codes),
            "skipped_existing": len(existing_codes),
            "generated": 0,
            "upserted": 0,
            "dry_run": dry_run,
        }

    funds_resp = (
        db.table("funds_master")
        .select(
            "fund_code,fund_name,core_asset_keywords,aimc_category,"
            "risk_spectrum,tax_type,management_fee_pct,top5_holdings"
        )
        .in_("fund_code", pending_codes)
        .execute()
    )
    funds_by_code = {
        row["fund_code"]: row
        for row in (funds_resp.data or [])
        if row.get("fund_code")
    }

    records: list[dict[str, Any]] = []
    skipped_stale = 0
    for code in pending_codes:
        fund = funds_by_code.get(code)
        if not fund:
            continue
        nav_resp = (
            db.table("fund_nav_history")
            .select(
                "nav_date,nav_value,daily_pct_change,ma_30,ma_90,z_score,"
                "buy_price,sell_price,volatility_30d,drawdown_90d_pct,rsi_14,bb_pct_b"
            )
            .eq("fund_code", code)
            .order("nav_date", desc=True)
            .limit(1)
            .execute()
        )
        nav_rows = nav_resp.data or []
        if not nav_rows:
            continue

        if not force:
            latest_brief_resp = (
                db.table("daily_briefs")
                .select("brief_date,nav_date")
                .eq("fund_code", code)
                .order("brief_date", desc=True)
                .limit(1)
                .execute()
            )
            latest_brief_rows = latest_brief_resp.data or []
            if latest_brief_rows:
                last_nav_date = latest_brief_rows[0].get("nav_date") or latest_brief_rows[0].get("brief_date")
                if last_nav_date and str(nav_rows[0]["nav_date"]) <= str(last_nav_date):
                    skipped_stale += 1
                    continue

        output = brief_gen.generate_brief(fund, nav_rows[0])
        records.append(
            {
                "fund_code": code,
                "brief_date": date_str,
                "nav_date": str(nav_rows[0]["nav_date"]),
                "summary_3_lines": output.summary_3_lines,
                "sentiment": output.sentiment,
            }
        )

    upserted = 0
    if not dry_run and records:
        for chunk in _chunked(records, BATCH_SIZE):
            db.table("daily_briefs").upsert(
                chunk, on_conflict="fund_code,brief_date"
            ).execute()
            upserted += len(chunk)

    return {
        "brief_date": date_str,
        "target_funds": len(target_codes),
        "skipped_existing": len(existing_codes),
        "skipped_stale": skipped_stale,
        "generated": len(records),
        "upserted": upserted,
        "dry_run": dry_run,
    }


def _format_alert_message(
    fund_code: str,
    nav: dict[str, Any],
    threshold_pct: float,
) -> str:
    pct = float(nav["daily_pct_change"])
    return (
        f"[ALERT] {fund_code}\n"
        f"NAV ({nav.get('nav_date')}): {nav.get('nav_value')} ({pct:+.2f}%)\n"
        f"ปรับตัวลงเกินเกณฑ์ที่ตั้งไว้ (-{threshold_pct:.2f}%)\n"
        "ข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน"
    )


def _format_brief_message(
    fund_code: str,
    brief: dict[str, Any],
    nav: dict[str, Any] | None,
) -> str:
    header = f"[Daily Brief] {fund_code} ({brief.get('sentiment')})"
    if nav and nav.get("nav_value") is not None:
        pct = nav.get("daily_pct_change")
        pct_str = f" ({float(pct):+.2f}%)" if pct is not None else ""
        header += f"\nNAV {nav.get('nav_date')}: {nav.get('nav_value')}{pct_str}"
    return f"{header}\n{brief.get('summary_3_lines')}"


def dispatch_notifications(
    line: LinePushClient | None,
    db: Any,
    sent_date: date | None = None,
    dry_run: bool = False,
    frontend_origin: str = "http://127.0.0.1:3000",
) -> dict[str, Any]:
    """Evaluate ALERT_DROP and DAILY_BRIEF for linked users and send idempotently."""
    target_date = sent_date or date.today()
    date_str = target_date.isoformat()

    if not dry_run and line is None:
        raise RuntimeError("LinePushClient is required when dry_run=False")

    watched_resp = (
        db.table("user_funds")
        .select("user_id,fund_code,alert_nav_drop_pct")
        .eq("is_active", True)
        .execute()
    )
    watched_rows = watched_resp.data or []
    if not watched_rows:
        return {
            "sent_date": date_str,
            "linked_users": 0,
            "alerts_sent": 0,
            "briefs_sent": 0,
            "skipped_duplicate": 0,
            "dry_run": dry_run,
        }

    user_ids = sorted({str(r["user_id"]) for r in watched_rows if r.get("user_id")})
    profiles_resp = (
        db.table("user_profiles")
        .select("id,line_user_id")
        .in_("id", user_ids)
        .execute()
    )
    line_by_user: dict[str, str] = {
        str(r["id"]): str(r["line_user_id"]).strip()
        for r in (profiles_resp.data or [])
        if r.get("id") and r.get("line_user_id")
    }

    if not line_by_user:
        return {
            "sent_date": date_str,
            "linked_users": 0,
            "alerts_sent": 0,
            "briefs_sent": 0,
            "skipped_duplicate": 0,
            "dry_run": dry_run,
        }

    logs_resp = (
        db.table("notification_logs")
        .select("user_id,fund_code,notif_type")
        .eq("sent_date", date_str)
        .execute()
    )
    sent_keys: set[tuple[str, str, str]] = {
        (str(r["user_id"]), str(r["fund_code"]), str(r["notif_type"]))
        for r in (logs_resp.data or [])
    }

    alert_logs_resp = (
        db.table("notification_logs")
        .select("user_id,fund_code,sent_date,nav_date")
        .eq("notif_type", "ALERT_DROP")
        .execute()
    )
    latest_alert_nav_date_by_key: dict[tuple[str, str], str] = {}
    for r in alert_logs_resp.data or []:
        k = (str(r.get("user_id") or ""), str(r.get("fund_code") or ""))
        nd = str(r.get("nav_date") or r.get("sent_date") or "")
        if k[0] and k[1] and nd > latest_alert_nav_date_by_key.get(k, ""):
            latest_alert_nav_date_by_key[k] = nd

    fund_codes = sorted(
        {
            str(r["fund_code"])
            for r in watched_rows
            if str(r.get("user_id")) in line_by_user and r.get("fund_code")
        }
    )

    latest_nav_by_fund: dict[str, dict[str, Any]] = {}
    for code in fund_codes:
        nav_resp = (
            db.table("fund_nav_history")
            .select(
                "nav_date,nav_value,daily_pct_change,ma_30,ma_90,z_score,"
                "buy_price,sell_price,volatility_30d,drawdown_90d_pct,rsi_14,bb_pct_b"
            )
            .eq("fund_code", code)
            .order("nav_date", desc=True)
            .limit(1)
            .execute()
        )
        if nav_resp.data:
            latest_nav_by_fund[code] = nav_resp.data[0]

    master_resp = (
        db.table("funds_master")
        .select("fund_code,fund_name")
        .in_("fund_code", fund_codes)
        .execute()
    )
    names_by_code = {
        str(r["fund_code"]): str(r.get("fund_name") or r["fund_code"])
        for r in (master_resp.data or [])
        if r.get("fund_code")
    }
    dashboard_url = f"{frontend_origin.rstrip('/')}/dashboard"

    briefs_resp = (
        db.table("daily_briefs")
        .select("fund_code,summary_3_lines,sentiment")
        .eq("brief_date", date_str)
        .in_("fund_code", fund_codes)
        .execute()
    )
    brief_by_fund = {
        str(r["fund_code"]): r
        for r in (briefs_resp.data or [])
        if r.get("fund_code")
    }

    alerts_sent = 0
    briefs_sent = 0
    skipped_duplicate = 0
    errors = 0

    for row in watched_rows:
        user_id = str(row.get("user_id") or "")
        line_user_id = line_by_user.get(user_id)
        if not line_user_id:
            continue

        fund_code = str(row.get("fund_code") or "")
        if not fund_code:
            continue

        nav = latest_nav_by_fund.get(fund_code)
        threshold = row.get("alert_nav_drop_pct")

        if (
            threshold is not None
            and nav is not None
            and nav.get("daily_pct_change") is not None
            and float(nav["daily_pct_change"]) <= -float(threshold)
        ):
            key = (user_id, fund_code, "ALERT_DROP")
            nav_date_str = str(nav.get("nav_date") or "")
            last_alert_nav_date = latest_alert_nav_date_by_key.get((user_id, fund_code), "")
            if key in sent_keys or (nav_date_str and last_alert_nav_date >= nav_date_str):
                skipped_duplicate += 1
            else:
                msg = _format_alert_message(fund_code, nav, float(threshold))
                if not dry_run:
                    assert line is not None
                    flex_msg = build_alert_flex_message(
                        fund_code=fund_code,
                        fund_name=names_by_code.get(fund_code, fund_code),
                        nav=nav,
                        threshold_pct=float(threshold),
                        dashboard_url=dashboard_url,
                    )
                    try:
                        line.push_messages(line_user_id, [flex_msg])
                    except httpx.HTTPError:
                        errors += 1
                    else:
                        db.table("notification_logs").upsert(
                            {
                                "user_id": user_id,
                                "fund_code": fund_code,
                                "notif_type": "ALERT_DROP",
                                "sent_date": date_str,
                                "nav_date": nav_date_str or None,
                            },
                            on_conflict="user_id,fund_code,notif_type,sent_date",
                        ).execute()
                        sent_keys.add(key)
                        if nav_date_str > last_alert_nav_date:
                            latest_alert_nav_date_by_key[(user_id, fund_code)] = nav_date_str
                        alerts_sent += 1
                else:
                    alerts_sent += 1

        brief = brief_by_fund.get(fund_code)
        if brief is not None:
            key = (user_id, fund_code, "DAILY_BRIEF")
            if key in sent_keys:
                skipped_duplicate += 1
            else:
                msg = _format_brief_message(fund_code, brief, nav)
                if not dry_run:
                    assert line is not None
                    bubble = build_fund_bubble(
                        fund_code=fund_code,
                        fund_name=names_by_code.get(fund_code, fund_code),
                        nav=nav,
                        brief=brief,
                        dashboard_url=dashboard_url,
                    )
                    flex_msg = build_watchlist_flex_message(
                        [bubble],
                        alt_text=f"[Daily Brief] {fund_code} ({brief.get('sentiment')})",
                    )
                    try:
                        line.push_messages(line_user_id, [flex_msg])
                    except httpx.HTTPError:
                        errors += 1
                    else:
                        db.table("notification_logs").upsert(
                            {
                                "user_id": user_id,
                                "fund_code": fund_code,
                                "notif_type": "DAILY_BRIEF",
                                "sent_date": date_str,
                                "nav_date": (
                                    str(nav.get("nav_date"))
                                    if nav and nav.get("nav_date")
                                    else None
                                ),
                            },
                            on_conflict="user_id,fund_code,notif_type,sent_date",
                        ).execute()
                        sent_keys.add(key)
                        briefs_sent += 1
                else:
                    briefs_sent += 1

    return {
        "sent_date": date_str,
        "linked_users": len(line_by_user),
        "alerts_sent": alerts_sent,
        "briefs_sent": briefs_sent,
        "skipped_duplicate": skipped_duplicate,
        "errors": errors,
        "dry_run": dry_run,
    }
