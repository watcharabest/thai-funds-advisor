import json
import logging
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request

from app.core.config import Settings, get_settings
from app.core.supabase import get_supabase_admin
from app.services.line_client import LinePushClient, verify_line_signature
from app.services.line_webhook import process_line_events

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


def _handle_events_background(
    events: list[dict[str, Any]],
    settings: Settings,
) -> None:
    try:
        db = get_supabase_admin()
        with LinePushClient(settings.line_channel_access_token) as line:
            process_line_events(
                events,
                db,
                line,
                frontend_origin=settings.resolved_frontend_url,
            )
    except Exception:
        logger.exception("Failed processing LINE webhook events in background")


@router.post("/line")
async def line_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_line_signature: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    if not settings.line_channel_secret or settings.line_channel_secret.startswith("your-"):
        raise HTTPException(
            status_code=503, detail="LINE_CHANNEL_SECRET must be set in .env"
        )

    body = await request.body()
    if not verify_line_signature(body, x_line_signature or "", settings.line_channel_secret):
        raise HTTPException(status_code=401, detail="Invalid X-Line-Signature")

    try:
        payload = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON payload") from exc

    events = payload.get("events") or []
    if not events:
        return {"status": "ok", "queued": 0}

    if (
        not settings.line_channel_access_token
        or settings.line_channel_access_token.startswith("your-")
    ):
        raise HTTPException(
            status_code=503, detail="LINE_CHANNEL_ACCESS_TOKEN must be set in .env"
        )

    background_tasks.add_task(_handle_events_background, events, settings)
    return {"status": "ok", "queued": len(events)}
