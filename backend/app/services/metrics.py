from datetime import date
import math
from statistics import mean, pstdev
from typing import Any


def _ema_series(values: list[float], period: int) -> list[float | None]:
    """Compute Exponential Moving Average series seeded by SMA(period)."""
    out: list[float | None] = [None] * len(values)
    if len(values) < period:
        return out
    k = 2.0 / (period + 1)
    ema = mean(values[:period])
    out[period - 1] = ema
    for i in range(period, len(values)):
        ema = values[i] * k + ema * (1.0 - k)
        out[i] = ema
    return out


def _rsi_series(values: list[float], period: int = 14) -> list[float | None]:
    """Compute Wilder 14-period RSI (0-100)."""
    out: list[float | None] = [None] * len(values)
    if len(values) <= period:
        return out

    gains: list[float] = []
    losses: list[float] = []
    for i in range(1, period + 1):
        delta = values[i] - values[i - 1]
        gains.append(max(delta, 0.0))
        losses.append(max(-delta, 0.0))

    avg_gain = sum(gains) / period
    avg_loss = sum(losses) / period

    def _to_rsi(ag: float, al: float) -> float:
        if al == 0:
            return 100.0 if ag > 0 else 50.0
        rs = ag / al
        return round(100.0 - (100.0 / (1.0 + rs)), 2)

    out[period] = _to_rsi(avg_gain, avg_loss)
    for i in range(period + 1, len(values)):
        delta = values[i] - values[i - 1]
        gain = max(delta, 0.0)
        loss = max(-delta, 0.0)
        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period
        out[i] = _to_rsi(avg_gain, avg_loss)

    return out


def compute_nav_metrics(
    fund_code: str,
    nav_points: list[tuple[date, float] | dict[str, Any]],
) -> list[dict[str, Any]]:
    """Compute quant metrics & technical indicators (RSI-14, MACD, Bollinger %B) in pure Python."""
    deduped: dict[date, dict[str, Any]] = {}
    for point in nav_points:
        if isinstance(point, dict):
            nav_date = point["nav_date"]
            if isinstance(nav_date, str):
                nav_date = date.fromisoformat(nav_date)
            deduped[nav_date] = {
                "nav_value": float(point["nav_value"]),
                "buy_price": point.get("buy_price"),
                "sell_price": point.get("sell_price"),
                "net_asset": point.get("net_asset"),
            }
        else:
            nav_date, nav_value = point
            deduped[nav_date] = {
                "nav_value": float(nav_value),
                "buy_price": None,
                "sell_price": None,
                "net_asset": None,
            }

    ordered = sorted(deduped.items(), key=lambda item: item[0])
    values = [item["nav_value"] for _, item in ordered]

    rsi_14_list = _rsi_series(values, 14)
    ema_12 = _ema_series(values, 12)
    ema_26 = _ema_series(values, 26)

    macd_raw: list[float | None] = [
        (e12 - e26) if (e12 is not None and e26 is not None) else None
        for e12, e26 in zip(ema_12, ema_26)
    ]
    valid_macd_indices = [i for i, m in enumerate(macd_raw) if m is not None]
    valid_macd_vals = [macd_raw[i] for i in valid_macd_indices if macd_raw[i] is not None]
    macd_sig_compact = _ema_series(valid_macd_vals, 9)
    macd_signal_list: list[float | None] = [None] * len(values)
    for idx_pos, orig_idx in enumerate(valid_macd_indices):
        macd_signal_list[orig_idx] = macd_sig_compact[idx_pos]

    daily_returns: list[float | None] = []
    rows: list[dict[str, Any]] = []

    for idx, (nav_date, info) in enumerate(ordered):
        val = info["nav_value"]
        daily_pct_change: float | None = None
        if idx > 0 and values[idx - 1] > 0:
            daily_pct_change = round(
                ((val - values[idx - 1]) / values[idx - 1]) * 100.0,
                3,
            )
        daily_returns.append(daily_pct_change)

        bb_pct_b: float | None = None
        if idx >= 19:
            window_20 = values[idx - 19 : idx + 1]
            mean_20 = mean(window_20)
            std_20 = pstdev(window_20)
            if std_20 > 0:
                lower = mean_20 - 2.0 * std_20
                upper = mean_20 + 2.0 * std_20
                raw_b = ((val - lower) / (upper - lower)) * 100.0
                bb_pct_b = round(max(min(raw_b, 999.99), -999.99), 2)

        ma_30: float | None = None
        z_score: float | None = None
        if idx >= 29:
            window_30 = values[idx - 29 : idx + 1]
            mean_30 = mean(window_30)
            ma_30 = round(mean_30, 4)
            std_30 = pstdev(window_30)
            if std_30 > 0:
                raw_z = (val - mean_30) / std_30
                z_score = round(max(min(raw_z, 999.999), -999.999), 3)

        ma_90: float | None = None
        if idx >= 89:
            window_90 = values[idx - 89 : idx + 1]
            ma_90 = round(mean(window_90), 4)

        volatility_30d: float | None = None
        if idx >= 30:
            ret_window = [r for r in daily_returns[idx - 29 : idx + 1] if r is not None]
            if len(ret_window) >= 30:
                vol = pstdev(ret_window) * math.sqrt(252)
                volatility_30d = round(min(vol, 999.999), 3)

        drawdown_90d_pct: float | None = None
        peak_window = values[max(0, idx - 89) : idx + 1]
        peak_90 = max(peak_window)
        if peak_90 > 0:
            dd = ((val - peak_90) / peak_90) * 100.0
            drawdown_90d_pct = round(max(min(dd, 999.999), -999.999), 3)

        m_line = macd_raw[idx]
        m_sig = macd_signal_list[idx]
        m_hist = (m_line - m_sig) if (m_line is not None and m_sig is not None) else None

        rows.append(
            {
                "fund_code": fund_code,
                "nav_date": nav_date.isoformat(),
                "nav_value": round(val, 4),
                "buy_price": (
                    round(float(info["buy_price"]), 4)
                    if info.get("buy_price") is not None
                    else None
                ),
                "sell_price": (
                    round(float(info["sell_price"]), 4)
                    if info.get("sell_price") is not None
                    else None
                ),
                "net_asset": (
                    round(float(info["net_asset"]), 2)
                    if info.get("net_asset") is not None
                    else None
                ),
                "daily_pct_change": daily_pct_change,
                "ma_30": ma_30,
                "ma_90": ma_90,
                "z_score": z_score,
                "volatility_30d": volatility_30d,
                "drawdown_90d_pct": drawdown_90d_pct,
                "rsi_14": rsi_14_list[idx],
                "macd_line": round(m_line, 4) if m_line is not None else None,
                "macd_signal": round(m_sig, 4) if m_sig is not None else None,
                "macd_histogram": round(m_hist, 4) if m_hist is not None else None,
                "bb_pct_b": bb_pct_b,
            }
        )

    return rows
