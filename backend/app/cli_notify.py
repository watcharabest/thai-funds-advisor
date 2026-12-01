import argparse
from datetime import date
import json

from app.core.config import get_settings
from app.core.supabase import get_supabase_admin
from app.services.brief_generator import BriefGenerator
from app.services.line_client import LinePushClient
from app.services.notifications import dispatch_notifications, generate_daily_briefs


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate daily AI briefs and dispatch LINE notifications."
    )
    parser.add_argument(
        "--skip-briefs",
        action="store_true",
        help="Skip LLM brief generation and only dispatch notifications.",
    )
    parser.add_argument(
        "--funds",
        type=str,
        default="",
        help="Comma-separated fund codes for brief generation.",
    )
    parser.add_argument(
        "--date",
        type=str,
        default="",
        help="Target date in YYYY-MM-DD (default: today).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Regenerate daily briefs even if today's brief already exists.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Evaluate without writing briefs/logs or sending LINE pushes.",
    )
    args = parser.parse_args()

    target_date = date.fromisoformat(args.date) if args.date else None
    fund_codes = [c.strip() for c in args.funds.split(",") if c.strip()] or None
    settings = get_settings()
    db = get_supabase_admin()

    result: dict[str, object] = {}
    if not args.skip_briefs:
        with BriefGenerator(
            gemini_api_key=settings.gemini_api_key,
            groq_api_key=settings.groq_api_key,
        ) as brief_gen:
            result["briefs"] = generate_daily_briefs(
                brief_gen,
                db,
                brief_date=target_date,
                fund_codes=fund_codes,
                dry_run=args.dry_run,
                force=args.force,
            )

    if args.dry_run:
        result["dispatch"] = dispatch_notifications(
            None, db, sent_date=target_date, dry_run=True
        )
    else:
        with LinePushClient(settings.line_channel_access_token) as line:
            result["dispatch"] = dispatch_notifications(
                line, db, sent_date=target_date, dry_run=False
            )

    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
