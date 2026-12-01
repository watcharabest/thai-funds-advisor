import json
import time
from typing import Any, Literal

import httpx
from pydantic import BaseModel, Field

GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"


class BriefOutput(BaseModel):
    summary_3_lines: str = Field(min_length=1)
    sentiment: Literal["Positive", "Negative", "Neutral"]


def _is_configured(key: str) -> bool:
    return bool(key and not key.startswith("your-"))


class BriefGenerator:
    """Generates 3-line Thai mutual fund briefs via Gemini Flash with fallback."""

    def __init__(
        self,
        gemini_api_key: str = "",
        groq_api_key: str = "",
        gemini_model: str = "gemini-3.5-flash-lite",
        gemini_fallback_model: str = "gemini-3.1-flash-lite",
        groq_model: str = "llama-3.3-70b-versatile",
        retry_delay_sec: float = 1.0,
        timeout: float = 20.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not _is_configured(gemini_api_key) and not _is_configured(groq_api_key):
            raise RuntimeError("GEMINI_API_KEY or GROQ_API_KEY must be set in .env")

        self._gemini_api_key = gemini_api_key
        self._groq_api_key = groq_api_key
        self._gemini_model = gemini_model
        self._gemini_fallback_model = gemini_fallback_model
        self._groq_model = groq_model
        self._retry_delay_sec = retry_delay_sec
        self._client = httpx.Client(timeout=timeout, transport=transport)

    def __enter__(self) -> "BriefGenerator":
        return self

    def __exit__(self, *args: object) -> None:
        self.close()

    def close(self) -> None:
        self._client.close()

    @staticmethod
    def _build_prompt(fund: dict[str, Any], latest_nav: dict[str, Any]) -> str:
        top5 = fund.get("top5_holdings") or []
        top5_str = ", ".join(
            f"{h.get('name')} ({h.get('ratio')}%)"
            for h in top5[:5]
            if isinstance(h, dict) and h.get("name")
        )
        return (
            "You are a Thai mutual fund data assistant. "
            "Use ONLY the provided numbers and metadata. Do not invent external news, prices, or events.\n"
            "Return strict JSON with keys: summary_3_lines (string) and sentiment "
            '("Positive", "Negative", or "Neutral").\n'
            "summary_3_lines must be 3 concise Thai bullet lines (starting with '• ') synthesizing: "
            "(1) latest NAV & daily % move, (2) Z-score / MA30 / MA90 / 90d drawdown & 30d volatility positioning, "
            "and (3) risk level / category / top holdings context. "
            "Do NOT include any disclaimer text inside summary_3_lines.\n\n"
            f"Fund Code: {fund.get('fund_code')}\n"
            f"Fund Name: {fund.get('fund_name')}\n"
            f"Category: {fund.get('aimc_category') or fund.get('core_asset_keywords', '')}\n"
            f"Risk Spectrum (1-8): {fund.get('risk_spectrum')}\n"
            f"Tax Type: {fund.get('tax_type')}\n"
            f"Management Fee %: {fund.get('management_fee_pct')}\n"
            f"Top 5 Holdings: {top5_str}\n"
            f"NAV Date: {latest_nav.get('nav_date')}\n"
            f"NAV Value: {latest_nav.get('nav_value')}\n"
            f"Daily % Change: {latest_nav.get('daily_pct_change')}\n"
            f"MA30: {latest_nav.get('ma_30')}\n"
            f"MA90: {latest_nav.get('ma_90')}\n"
            f"Z-Score (30d): {latest_nav.get('z_score')}\n"
            f"Volatility (30d %): {latest_nav.get('volatility_30d')}\n"
            f"Drawdown from 90d High (%): {latest_nav.get('drawdown_90d_pct')}\n"
        )

    @staticmethod
    def _parse_output(raw_text: str) -> BriefOutput:
        cleaned = raw_text.strip()
        if cleaned.startswith("```"):
            lines = cleaned.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            cleaned = "\n".join(lines).strip()
        return BriefOutput.model_validate(json.loads(cleaned))

    def _call_gemini(self, prompt: str, model: str) -> str:
        url = f"{GEMINI_BASE_URL}/{model}:generateContent"
        for attempt in range(2):
            resp = self._client.post(
                url,
                headers={"x-goog-api-key": self._gemini_api_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "temperature": 0.2,
                    },
                },
            )
            if resp.status_code in (429, 503) and attempt == 0:
                if self._retry_delay_sec > 0:
                    time.sleep(self._retry_delay_sec)
                continue
            resp.raise_for_status()
            data = resp.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]

        raise RuntimeError(f"Gemini call failed for {model}")

    def _call_groq(self, prompt: str) -> str:
        resp = self._client.post(
            GROQ_CHAT_URL,
            headers={"Authorization": f"Bearer {self._groq_api_key}"},
            json={
                "model": self._groq_model,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": 0.2,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]

    def generate_brief(
        self,
        fund: dict[str, Any],
        latest_nav: dict[str, Any],
    ) -> BriefOutput:
        prompt = self._build_prompt(fund, latest_nav)
        last_err: Exception | None = None

        if _is_configured(self._gemini_api_key):
            models = [self._gemini_model]
            if (
                self._gemini_fallback_model
                and self._gemini_fallback_model != self._gemini_model
            ):
                models.append(self._gemini_fallback_model)

            for model in models:
                try:
                    return self._parse_output(self._call_gemini(prompt, model))
                except (httpx.HTTPError, ValueError, KeyError, IndexError) as exc:
                    last_err = exc

        if _is_configured(self._groq_api_key):
            return self._parse_output(self._call_groq(prompt))

        assert last_err is not None
        raise last_err
