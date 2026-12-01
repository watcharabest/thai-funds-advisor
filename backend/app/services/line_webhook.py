from datetime import datetime, timezone
import re
from typing import Any

from app.services.line_client import LinePushClient
from app.services.line_flex import (
    NON_ADVISORY_NOTE,
    build_fund_bubble,
    build_watchlist_flex_message,
    strip_disclaimer,
)

LINK_CODE_RE = re.compile(r"^LINK-[A-Z0-9]{6}$")


def _parse_iso_utc(value: object) -> datetime:
    dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def handle_link_code(
    db: Any,
    line_user_id: str,
    code: str,
    now: datetime | None = None,
) -> str:
    """Validate LINK-XXXXXX code and bind line_user_id to user_profiles."""
    normalized = code.strip().upper()
    current = now or datetime.now(timezone.utc)

    resp = (
        db.table("line_link_codes")
        .select("code,user_id,expires_at,used_at")
        .eq("code", normalized)
        .limit(1)
        .execute()
    )
    rows = resp.data or []
    if not rows:
        return "ไม่พบรหัสเชื่อมต่อนี้ กรุณาสร้างรหัสใหม่จากหน้าเว็บ"

    row = rows[0]
    if row.get("used_at") is not None:
        return "รหัสเชื่อมต่อนี้ถูกใช้งานแล้ว กรุณาสร้างรหัสใหม่จากหน้าเว็บ"

    expires_at = _parse_iso_utc(row["expires_at"])
    if expires_at <= current:
        return "รหัสเชื่อมต่อนี้หมดอายุแล้ว กรุณาสร้างรหัสใหม่จากหน้าเว็บ"

    user_id = str(row["user_id"])
    db.table("user_profiles").update({"line_user_id": None}).eq(
        "line_user_id", line_user_id
    ).execute()
    db.table("user_profiles").update({"line_user_id": line_user_id}).eq(
        "id", user_id
    ).execute()
    db.table("line_link_codes").update(
        {"line_user_id": line_user_id, "used_at": current.isoformat()}
    ).eq("code", normalized).execute()

    return 'เชื่อมต่อบัญชีสำเร็จ! พิมพ์ "สรุป" หรือ "status" เพื่อดูสรุปกองทุนของคุณ'


def handle_help_command(frontend_origin: str = "http://127.0.0.1:3000") -> str:
    """Return available LINE OA commands and dashboard URL."""
    dashboard_url = f"{frontend_origin.rstrip('/')}/dashboard"
    return (
        "คำสั่งที่ใช้งานได้:\n"
        '• พิมพ์ "สรุป", "status" หรือ "summary" — ดู NAV ล่าสุด, Z-Score และสรุป AI\n'
        "• ส่งรหัส LINK-XXXXXX — เชื่อมต่อบัญชีจากหน้าเว็บ\n"
        '• พิมพ์ "help" หรือ "วิธีใช้" — แสดงคำสั่งทั้งหมด\n\n'
        f"จัดการ Watchlist: {dashboard_url}"
    )


def handle_status_command(db: Any, line_user_id: str) -> str:
    """Return latest NAV, Z-Score, and AI brief for the linked user's active watchlist."""
    profile_resp = (
        db.table("user_profiles")
        .select("id")
        .eq("line_user_id", line_user_id)
        .limit(1)
        .execute()
    )
    profiles = profile_resp.data or []
    if not profiles:
        return "ยังไม่ได้เชื่อมต่อบัญชี กรุณาส่งรหัส LINK-XXXXXX จากหน้า Dashboard เพื่อเชื่อมต่อก่อนใช้งาน"

    user_id = str(profiles[0]["id"])
    watched_resp = (
        db.table("user_funds")
        .select("fund_code,alert_nav_drop_pct")
        .eq("user_id", user_id)
        .eq("is_active", True)
        .execute()
    )
    watched = watched_resp.data or []
    if not watched:
        return "ยังไม่มีกองทุนใน Watchlist กรุณาเพิ่มกองทุนจากหน้าเว็บ"

    sections: list[str] = []
    for item in watched:
        fund_code = str(item["fund_code"])
        nav_resp = (
            db.table("fund_nav_history")
            .select("nav_date,nav_value,daily_pct_change,z_score")
            .eq("fund_code", fund_code)
            .order("nav_date", desc=True)
            .limit(1)
            .execute()
        )
        brief_resp = (
            db.table("daily_briefs")
            .select("brief_date,summary_3_lines,sentiment")
            .eq("fund_code", fund_code)
            .order("brief_date", desc=True)
            .limit(1)
            .execute()
        )

        lines = [f"• {fund_code}"]
        nav_rows = nav_resp.data or []
        if nav_rows:
            nav = nav_rows[0]
            pct = nav.get("daily_pct_change")
            z_val = nav.get("z_score")
            details: list[str] = []
            if pct is not None:
                details.append(f"{float(pct):+.2f}%")
            if z_val is not None:
                details.append(f"Z: {float(z_val):.2f}")
            detail_str = f" ({', '.join(details)})" if details else ""
            lines.append(
                f"  NAV {nav.get('nav_date')}: {nav.get('nav_value')}{detail_str}"
            )
        else:
            lines.append("  ยังไม่มีข้อมูล NAV")

        brief_rows = brief_resp.data or []
        if brief_rows:
            brief = brief_rows[0]
            summary = str(brief.get("summary_3_lines") or "").strip()
            summary_lines = [
                ln for ln in summary.splitlines() if ln.strip() != NON_ADVISORY_NOTE
            ]
            clean_summary = "\n".join(summary_lines).strip()
            lines.append(f"  [{brief.get('sentiment')}] {clean_summary}")

        sections.append("\n".join(lines))

    return "\n\n".join(sections) + f"\n\n{NON_ADVISORY_NOTE}"


def build_status_messages(
    db: Any,
    line_user_id: str,
    frontend_origin: str = "http://127.0.0.1:3000",
) -> list[dict[str, Any]]:
    """Build Flex Message carousel (or text prompt if unlinked/empty) for status."""
    profile_resp = (
        db.table("user_profiles")
        .select("id")
        .eq("line_user_id", line_user_id)
        .limit(1)
        .execute()
    )
    profiles = profile_resp.data or []
    if not profiles:
        return [
            {
                "type": "text",
                "text": "ยังไม่ได้เชื่อมต่อบัญชี กรุณาส่งรหัส LINK-XXXXXX จากหน้า Dashboard เพื่อเชื่อมต่อก่อนใช้งาน",
            }
        ]

    user_id = str(profiles[0]["id"])
    watched_resp = (
        db.table("user_funds")
        .select("fund_code,alert_nav_drop_pct")
        .eq("user_id", user_id)
        .eq("is_active", True)
        .execute()
    )
    watched = watched_resp.data or []
    if not watched:
        return [
            {
                "type": "text",
                "text": "ยังไม่มีกองทุนใน Watchlist กรุณาเพิ่มกองทุนจากหน้าเว็บ",
            }
        ]

    fund_codes = [str(item["fund_code"]) for item in watched if item.get("fund_code")]
    master_resp = (
        db.table("funds_master")
        .select("fund_code,fund_name,risk_spectrum")
        .in_("fund_code", fund_codes)
        .execute()
    )
    master_by_code = {
        str(r["fund_code"]): r
        for r in (master_resp.data or [])
        if r.get("fund_code")
    }

    dashboard_url = f"{frontend_origin.rstrip('/')}/dashboard"
    cards: list[dict[str, Any]] = []
    alt_parts: list[str] = []

    for item in watched:
        fund_code = str(item["fund_code"])
        nav_resp = (
            db.table("fund_nav_history")
            .select("nav_date,nav_value,daily_pct_change,ma_30,ma_90,z_score,buy_price,sell_price,drawdown_90d_pct,rsi_14,bb_pct_b")
            .eq("fund_code", fund_code)
            .order("nav_date", desc=True)
            .limit(1)
            .execute()
        )
        brief_resp = (
            db.table("daily_briefs")
            .select("brief_date,summary_3_lines,sentiment")
            .eq("fund_code", fund_code)
            .order("brief_date", desc=True)
            .limit(1)
            .execute()
        )
        nav = (nav_resp.data or [None])[0]
        brief = (brief_resp.data or [None])[0]

        meta = master_by_code.get(fund_code, {})
        cards.append(
            build_fund_bubble(
                fund_code=fund_code,
                fund_name=str(meta.get("fund_name") or fund_code),
                nav=nav,
                brief=brief,
                dashboard_url=dashboard_url,
                risk_spectrum=meta.get("risk_spectrum"),
            )
        )
        if nav and nav.get("nav_value") is not None:
            pct = nav.get("daily_pct_change")
            pct_s = f" ({float(pct):+.2f}%)" if pct is not None else ""
            alt_parts.append(f"{fund_code}: {nav.get('nav_value')}{pct_s}")
        else:
            alt_parts.append(fund_code)

    alt_text = "สรุปกองทุน: " + " | ".join(alt_parts)
    return [build_watchlist_flex_message(cards, alt_text=alt_text)]


def process_line_events(
    events: list[dict[str, Any]],
    db: Any,
    line: LinePushClient,
    now: datetime | None = None,
    frontend_origin: str = "http://127.0.0.1:3000",
) -> int:
    """Process incoming LINE webhook text message events and reply."""
    processed = 0
    for event in events:
        if event.get("type") != "message":
            continue
        message = event.get("message") or {}
        if message.get("type") != "text":
            continue

        reply_token = str(event.get("replyToken") or "").strip()
        line_user_id = str((event.get("source") or {}).get("userId") or "").strip()
        if not reply_token or not line_user_id:
            continue

        text = str(message.get("text") or "").strip()
        lowered = text.lower()
        if LINK_CODE_RE.match(text.upper()):
            messages = [{"type": "text", "text": handle_link_code(db, line_user_id, text, now=now)}]
        elif lowered in {"สรุป", "status", "summary"}:
            messages = build_status_messages(
                db, line_user_id, frontend_origin=frontend_origin
            )
        elif lowered in {"help", "วิธีใช้"}:
            messages = [{"type": "text", "text": handle_help_command(frontend_origin=frontend_origin)}]
        else:
            messages = [
                {
                    "type": "text",
                    "text": 'พิมพ์ "สรุป" / "status" เพื่อดูสรุปกองทุน หรือ "help" เพื่อดูคำสั่งทั้งหมด',
                }
            ]

        line.reply_messages(reply_token, messages)
        processed += 1

    return processed
