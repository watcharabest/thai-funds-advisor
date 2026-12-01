import base64
import hashlib
import hmac
from typing import Any

import httpx

LINE_PUSH_URL = "https://api.line.me/v2/bot/message/push"
LINE_REPLY_URL = "https://api.line.me/v2/bot/message/reply"


def verify_line_signature(body: bytes, signature: str, channel_secret: str) -> bool:
    """Verify LINE X-Line-Signature (HMAC-SHA256 base64 digest)."""
    if not signature or not channel_secret or channel_secret.startswith("your-"):
        return False
    digest = hmac.new(
        channel_secret.encode("utf-8"), body, hashlib.sha256
    ).digest()
    expected = base64.b64encode(digest).decode("utf-8")
    return hmac.compare_digest(expected, signature)


class LinePushClient:
    """Minimal LINE Messaging API push client."""

    def __init__(
        self,
        channel_access_token: str,
        timeout: float = 10.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not channel_access_token or channel_access_token.startswith("your-"):
            raise RuntimeError("LINE_CHANNEL_ACCESS_TOKEN must be set in .env")

        self._client = httpx.Client(
            headers={
                "Authorization": f"Bearer {channel_access_token}",
                "Content-Type": "application/json",
            },
            timeout=timeout,
            transport=transport,
        )

    def __enter__(self) -> "LinePushClient":
        return self

    def __exit__(self, *args: object) -> None:
        self.close()

    def close(self) -> None:
        self._client.close()

    def push_messages(
        self, line_user_id: str, messages: list[dict[str, Any]]
    ) -> None:
        resp = self._client.post(
            LINE_PUSH_URL,
            json={"to": line_user_id, "messages": messages[:5]},
        )
        resp.raise_for_status()

    def push_text(self, line_user_id: str, text: str) -> None:
        self.push_messages(line_user_id, [{"type": "text", "text": text[:5000]}])

    def reply_messages(
        self, reply_token: str, messages: list[dict[str, Any]]
    ) -> None:
        resp = self._client.post(
            LINE_REPLY_URL,
            json={"replyToken": reply_token, "messages": messages[:5]},
        )
        resp.raise_for_status()

    def reply_text(self, reply_token: str, text: str) -> None:
        self.reply_messages(reply_token, [{"type": "text", "text": text[:5000]}])
