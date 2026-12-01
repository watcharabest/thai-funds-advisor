from datetime import date

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.core.supabase import get_supabase_admin
from app.services.brief_generator import BriefGenerator
from app.services.ingest import ingest_nav_history, sync_funds_master
from app.services.line_client import LinePushClient
from app.services.notifications import dispatch_notifications, generate_daily_briefs
from app.services.sec_client import SECClient

router = APIRouter(prefix="/jobs", tags=["jobs"])


class IngestNavRequest(BaseModel):
    sync_master: bool = False
    fund_codes: list[str] | None = None
    backfill_days: int = Field(default=120, ge=1, le=365)
    dry_run: bool = False


def verify_cron_secret(
    x_cron_secret: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> None:
    if settings.cron_secret and x_cron_secret != settings.cron_secret:
        raise HTTPException(status_code=401, detail="Invalid X-Cron-Secret")


@router.post("/ingest-nav", dependencies=[Depends(verify_cron_secret)])
def run_ingest_nav(
    body: IngestNavRequest,
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    try:
        db = get_supabase_admin()
        with SECClient(settings.sec_api_key) as sec:
            master_summary = (
                sync_funds_master(sec, db, dry_run=body.dry_run)
                if body.sync_master
                else None
            )
            nav_summary = ingest_nav_history(
                sec,
                db,
                fund_codes=body.fund_codes,
                backfill_days=body.backfill_days,
                dry_run=body.dry_run,
            )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {
        "status": "ok",
        "sync_master": master_summary,
        "ingest_nav": nav_summary,
    }


class DispatchNotificationsRequest(BaseModel):
    generate_briefs: bool = True
    fund_codes: list[str] | None = None
    sent_date: date | None = None
    dry_run: bool = False


@router.post("/dispatch-notifications", dependencies=[Depends(verify_cron_secret)])
def run_dispatch_notifications(
    body: DispatchNotificationsRequest,
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    try:
        db = get_supabase_admin()
        briefs_summary = None
        if body.generate_briefs:
            with BriefGenerator(
                gemini_api_key=settings.gemini_api_key,
                groq_api_key=settings.groq_api_key,
            ) as brief_gen:
                briefs_summary = generate_daily_briefs(
                    brief_gen,
                    db,
                    brief_date=body.sent_date,
                    fund_codes=body.fund_codes,
                    dry_run=body.dry_run,
                )

        if body.dry_run:
            dispatch_summary = dispatch_notifications(
                None, db, sent_date=body.sent_date, dry_run=True
            )
        else:
            with LinePushClient(settings.line_channel_access_token) as line:
                dispatch_summary = dispatch_notifications(
                    line, db, sent_date=body.sent_date, dry_run=False
                )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {
        "status": "ok",
        "briefs": briefs_summary,
        "dispatch": dispatch_summary,
    }
