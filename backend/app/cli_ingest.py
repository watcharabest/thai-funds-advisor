import argparse
import json

from app.core.config import get_settings
from app.core.supabase import get_supabase_admin
from app.services.ingest import (
    enrich_funds_metadata,
    ingest_nav_history,
    sync_funds_master,
)
from app.services.sec_client import SECClient


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Ingest Thai mutual fund master & daily NAVs from SEC Open Data API."
    )
    parser.add_argument(
        "--sync-master",
        action="store_true",
        help="Sync funds_master from SEC v2 profiles API before NAV ingestion.",
    )
    parser.add_argument(
        "--enrich",
        action="store_true",
        help="Enrich funds_master with risk, dividend, fee, and top5 holdings.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-fetch full NAV window and recompute all metrics.",
    )
    parser.add_argument(
        "--funds",
        type=str,
        default="",
        help="Comma-separated fund codes (e.g. K-FEQ,RKF4). Defaults to active watched funds.",
    )
    parser.add_argument(
        "--days",
        type=int,
        default=120,
        help="Number of calendar days to backfill (default: 120).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and compute metrics without writing to Supabase.",
    )
    args = parser.parse_args()

    fund_codes = [c.strip() for c in args.funds.split(",") if c.strip()] or None
    settings = get_settings()
    db = get_supabase_admin()

    with SECClient(settings.sec_api_key) as sec:
        result: dict[str, object] = {}
        if args.sync_master:
            result["sync_master"] = sync_funds_master(sec, db, dry_run=args.dry_run)
        if args.enrich:
            result["enrich"] = enrich_funds_metadata(
                sec, db, fund_codes=fund_codes, dry_run=args.dry_run
            )
        result["ingest_nav"] = ingest_nav_history(
            sec,
            db,
            fund_codes=fund_codes,
            backfill_days=args.days,
            dry_run=args.dry_run,
            force_recompute=args.force,
        )

    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
