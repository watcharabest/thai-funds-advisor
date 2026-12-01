from fastapi import APIRouter

from app.core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict[str, object]:
    settings = get_settings()
    return {
        "status": "ok",
        "supabase_configured": bool(
            settings.supabase_url and settings.supabase_service_role_key
        ),
    }
