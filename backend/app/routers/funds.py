from datetime import date, timedelta
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from app.core.config import Settings, get_settings
from app.core.supabase import get_supabase_admin
from app.services.brief_generator import BriefGenerator
from app.services.ingest import enrich_funds_metadata, ingest_nav_history
from app.services.notifications import generate_daily_briefs
from app.services.sec_client import SECClient

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/funds", tags=["funds"])


def _sync_single_fund_task(fund_code: str, settings: Settings) -> None:
    """Background task: enrich metadata, backfill 180d NAV/metrics, and generate brief."""
    try:
        db = get_supabase_admin()
        with SECClient(settings.sec_api_key) as sec:
            enrich_funds_metadata(sec, db, fund_codes=[fund_code])
            ingest_nav_history(sec, db, fund_codes=[fund_code], backfill_days=180)
        with BriefGenerator(
            gemini_api_key=settings.gemini_api_key,
            groq_api_key=settings.groq_api_key,
        ) as brief_gen:
            generate_daily_briefs(brief_gen, db, fund_codes=[fund_code])
    except Exception:
        logger.exception("Background fund sync failed for %s", fund_code)


@router.post("/{fund_ref}/sync")
def sync_fund(
    fund_ref: str,
    background_tasks: BackgroundTasks,
    force: bool = False,
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    """Trigger background NAV/metrics/brief sync for a fund if missing or stale."""
    ref = fund_ref.strip()
    if not ref:
        raise HTTPException(status_code=400, detail="Invalid fund identifier")

    db = get_supabase_admin()
    master_resp = (
        db.table("funds_master")
        .select("fund_code")
        .eq("fund_code", ref)
        .limit(1)
        .execute()
    )
    rows = master_resp.data or []
    if not rows:
        master_resp = (
            db.table("funds_master")
            .select("fund_code")
            .eq("sec_proj_id", ref)
            .limit(1)
            .execute()
        )
        rows = master_resp.data or []

    if not rows:
        raise HTTPException(status_code=404, detail="Fund not found in catalog")

    fund_code = str(rows[0]["fund_code"])

    if not force:
        nav_resp = (
            db.table("fund_nav_history")
            .select("nav_date")
            .eq("fund_code", fund_code)
            .order("nav_date", desc=True)
            .limit(1)
            .execute()
        )
        brief_resp = (
            db.table("daily_briefs")
            .select("brief_date")
            .eq("fund_code", fund_code)
            .order("brief_date", desc=True)
            .limit(1)
            .execute()
        )
        nav_rows = nav_resp.data or []
        brief_rows = brief_resp.data or []
        if nav_rows and brief_rows:
            latest_nav_date = date.fromisoformat(str(nav_rows[0]["nav_date"]))
            if latest_nav_date >= date.today() - timedelta(days=4):
                return {
                    "status": "already_synced",
                    "fund_code": fund_code,
                    "queued": False,
                }

    background_tasks.add_task(_sync_single_fund_task, fund_code, settings)
    return {
        "status": "syncing",
        "fund_code": fund_code,
        "queued": True,
    }
