from typing import Any

NON_ADVISORY_NOTE = "ข้อมูลเพื่อการติดตามเท่านั้น ไม่ใช่คำแนะนำการลงทุน"


def strip_disclaimer(text: str) -> str:
    """Remove duplicate trailing/inline non-advisory disclaimer lines."""
    lines = [
        ln
        for ln in str(text or "").splitlines()
        if ln.strip() and ln.strip() != NON_ADVISORY_NOTE
    ]
    return "\n".join(lines).strip()


def _fmt_num(val: Any, digits: int = 2) -> str:
    if val is None or val == "":
        return "—"
    try:
        return f"{float(val):.{digits}f}"
    except (TypeError, ValueError):
        return "—"


def _to_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _build_confluence_line(nav: dict[str, Any] | None) -> tuple[str, str] | None:
    """Build a concise 1-line technical confluence summary (RSI 14 | %B | Confluence)."""
    if not nav:
        return None
    rsi = _to_float(nav.get("rsi_14"))
    bb = _to_float(nav.get("bb_pct_b"))
    if rsi is None and bb is None:
        return None

    z = _to_float(nav.get("z_score"))
    oversold_hits = (
        (1 if z is not None and z <= -1.5 else 0)
        + (1 if rsi is not None and rsi < 30 else 0)
        + (1 if bb is not None and bb < 0 else 0)
    )
    overheated_hits = (
        (1 if z is not None and z >= 1.5 else 0)
        + (1 if rsi is not None and rsi > 70 else 0)
        + (1 if bb is not None and bb > 100 else 0)
    )

    if oversold_hits > 0 and oversold_hits >= overheated_hits:
        status = f"{oversold_hits}/3 Oversold"
        color = "#E11D48"
    elif overheated_hits > 0:
        status = f"{overheated_hits}/3 Overheated"
        color = "#D97706"
    else:
        status = "Neutral"
        color = "#475569"

    rsi_str = f"RSI {rsi:.1f}" if rsi is not None else "RSI —"
    bb_str = f"%B {bb:.0f}%" if bb is not None else "%B —"
    return (f"{rsi_str}  |  {bb_str}  |  {status}", color)


def _resolve_badge(
    sentiment: str | None,
    z_score: Any,
    alert_threshold_pct: float | None,
) -> tuple[str, str]:
    if alert_threshold_pct is not None:
        return ("ALERT", "#DC2626")
    if z_score is not None:
        try:
            z = float(z_score)
            if z <= -2.0:
                return ("OVERSOLD", "#E11D48")
            if z >= 2.0:
                return ("OVERBOUGHT", "#D97706")
        except (TypeError, ValueError):
            pass

    s = (sentiment or "").strip()
    if s == "Positive":
        return ("POSITIVE", "#10B981")
    if s == "Negative":
        return ("NEGATIVE", "#E11D48")
    return ("NEUTRAL", "#475569")


def build_fund_bubble(
    fund_code: str,
    fund_name: str,
    nav: dict[str, Any] | None,
    brief: dict[str, Any] | None,
    dashboard_url: str,
    alert_threshold_pct: float | None = None,
    risk_spectrum: int | None = None,
) -> dict[str, Any]:
    """Build a single LINE Flex Message bubble card for a mutual fund."""
    nav_date = str((nav or {}).get("nav_date") or "—")
    nav_val = _fmt_num((nav or {}).get("nav_value"), 4)
    raw_pct = (nav or {}).get("daily_pct_change")
    pct_text = "—"
    pct_color = "#475569"
    if raw_pct is not None:
        try:
            pct_f = float(raw_pct)
            pct_text = f"{pct_f:+.2f}%"
            pct_color = "#059669" if pct_f > 0 else "#E11D48" if pct_f < 0 else "#475569"
        except (TypeError, ValueError):
            pass

    ma30 = _fmt_num((nav or {}).get("ma_30"), 4)
    ma90 = _fmt_num((nav or {}).get("ma_90"), 4)
    z_score = _fmt_num((nav or {}).get("z_score"), 2)
    dd_90 = _fmt_num((nav or {}).get("drawdown_90d_pct"), 2)
    buy_p = _fmt_num((nav or {}).get("buy_price"), 4)
    sell_p = _fmt_num((nav or {}).get("sell_price"), 4)

    badge_label, badge_color = _resolve_badge(
        (brief or {}).get("sentiment"),
        (nav or {}).get("z_score"),
        alert_threshold_pct,
    )

    summary_raw = str((brief or {}).get("summary_3_lines") or "")
    summary_clean = strip_disclaimer(summary_raw) or "ยังไม่มีสรุปตลาดประจำวันสำหรับกองทุนนี้"
    confluence = _build_confluence_line(nav)

    body_contents: list[dict[str, Any]] = [
        {
            "type": "box",
            "layout": "horizontal",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 3,
                    "contents": [
                        {
                            "type": "text",
                            "text": f"NAV ({nav_date})",
                            "size": "xs",
                            "color": "#64748B",
                        },
                        {
                            "type": "text",
                            "text": nav_val,
                            "size": "xl",
                            "weight": "bold",
                            "color": "#0F172A",
                        },
                    ],
                },
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 2,
                    "alignItems": "flex-end",
                    "contents": [
                        {
                            "type": "text",
                            "text": "Daily %",
                            "size": "xs",
                            "color": "#64748B",
                        },
                        {
                            "type": "text",
                            "text": pct_text,
                            "size": "lg",
                            "weight": "bold",
                            "color": pct_color,
                        },
                    ],
                },
            ],
        }
    ]

    if alert_threshold_pct is not None:
        body_contents.append(
            {
                "type": "text",
                "text": f"ปรับตัวลงเกินเกณฑ์ที่ตั้งไว้ (-{alert_threshold_pct:.2f}%)",
                "size": "xs",
                "weight": "bold",
                "color": "#DC2626",
                "margin": "sm",
                "wrap": True,
            }
        )

    body_contents.extend(
        [
            {
                "type": "text",
                "text": f"Buy: {buy_p}  |  Sell: {sell_p}",
                "size": "xxs",
                "color": "#64748B",
                "margin": "xs",
            },
            {
                "type": "box",
                "layout": "horizontal",
                "margin": "md",
                "paddingAll": "8px",
                "backgroundColor": "#F8FAFC",
                "cornerRadius": "8px",
                "contents": [
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": 1,
                        "contents": [
                            {"type": "text", "text": "MA30", "size": "xxs", "color": "#64748B"},
                            {"type": "text", "text": ma30, "size": "xs", "weight": "bold", "color": "#334155"},
                        ],
                    },
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": 1,
                        "contents": [
                            {"type": "text", "text": "MA90", "size": "xxs", "color": "#64748B"},
                            {"type": "text", "text": ma90, "size": "xs", "weight": "bold", "color": "#334155"},
                        ],
                    },
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": 1,
                        "contents": [
                            {"type": "text", "text": "Z-Score", "size": "xxs", "color": "#64748B"},
                            {"type": "text", "text": z_score, "size": "xs", "weight": "bold", "color": "#334155"},
                        ],
                    },
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": 1,
                        "contents": [
                            {"type": "text", "text": "90d DD", "size": "xxs", "color": "#64748B"},
                            {"type": "text", "text": f"{dd_90}%" if dd_90 != "—" else "—", "size": "xs", "weight": "bold", "color": "#334155"},
                        ],
                    },
                ],
            },
        ]
    )

    if confluence is not None:
        conf_text, conf_color = confluence
        body_contents.append(
            {
                "type": "text",
                "text": conf_text,
                "size": "xxs",
                "weight": "bold",
                "color": conf_color,
                "margin": "sm",
                "wrap": True,
            }
        )

    body_contents.extend(
        [
            {"type": "separator", "margin": "md"},
            {
                "type": "text",
                "text": "Daily Market Brief",
                "size": "xs",
                "weight": "bold",
                "color": "#475569",
                "margin": "md",
            },
            {
                "type": "text",
                "text": summary_clean,
                "size": "xs",
                "color": "#1E293B",
                "wrap": True,
                "margin": "xs",
            },
        ]
    )

    footer_contents: list[dict[str, Any]] = [
        {
            "type": "text",
            "text": NON_ADVISORY_NOTE,
            "size": "xxs",
            "color": "#64748B",
            "wrap": True,
        }
    ]
    if dashboard_url.startswith(("http://", "https://")):
        footer_contents.append(
            {
                "type": "button",
                "style": "primary",
                "color": "#10B981",
                "height": "sm",
                "margin": "sm",
                "action": {
                    "type": "uri",
                    "label": "เปิด Dashboard",
                    "uri": dashboard_url,
                },
            }
        )

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#0F172A",
            "paddingAll": "14px",
            "contents": [
                {
                    "type": "box",
                    "layout": "horizontal",
                    "alignItems": "center",
                    "contents": [
                        {
                            "type": "text",
                            "text": fund_code,
                            "size": "lg",
                            "weight": "bold",
                            "color": "#FFFFFF",
                            "flex": 1,
                        },
                        {
                            "type": "box",
                            "layout": "vertical",
                            "backgroundColor": badge_color,
                            "cornerRadius": "12px",
                            "paddingStart": "8px",
                            "paddingEnd": "8px",
                            "paddingTop": "2px",
                            "paddingBottom": "2px",
                            "flex": 0,
                            "contents": [
                                {
                                    "type": "text",
                                    "text": badge_label,
                                    "size": "xxs",
                                    "weight": "bold",
                                    "color": "#FFFFFF",
                                }
                            ],
                        },
                    ],
                },
                {
                    "type": "text",
                    "text": f"{fund_name or fund_code}" + (f" • Risk {risk_spectrum}" if risk_spectrum else ""),
                    "size": "xs",
                    "color": "#94A3B8",
                    "maxLines": 1,
                    "margin": "xs",
                },
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "paddingAll": "14px",
            "contents": body_contents,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "paddingAll": "12px",
            "contents": footer_contents,
        },
    }


def build_watchlist_flex_message(
    cards: list[dict[str, Any]],
    alt_text: str,
) -> dict[str, Any]:
    """Wrap 1 bubble or multiple bubbles (carousel) into a LINE Flex Message."""
    contents: dict[str, Any]
    if len(cards) == 1:
        contents = cards[0]
    else:
        contents = {"type": "carousel", "contents": cards[:12]}

    return {
        "type": "flex",
        "altText": (alt_text or "สรุปกองทุน Watchlist")[:400],
        "contents": contents,
    }


def build_alert_flex_message(
    fund_code: str,
    fund_name: str,
    nav: dict[str, Any],
    threshold_pct: float,
    dashboard_url: str,
) -> dict[str, Any]:
    """Build a single-fund Flex Message for an ALERT_DROP push notification."""
    bubble = build_fund_bubble(
        fund_code=fund_code,
        fund_name=fund_name,
        nav=nav,
        brief=None,
        dashboard_url=dashboard_url,
        alert_threshold_pct=threshold_pct,
    )
    pct_str = _fmt_num(nav.get("daily_pct_change"), 2)
    alt = f"[ALERT] {fund_code} NAV {nav.get('nav_value')} ({pct_str}%)"
    return {
        "type": "flex",
        "altText": alt[:400],
        "contents": bubble,
    }
