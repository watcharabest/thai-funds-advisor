from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.routers import funds, health, jobs, webhooks

settings = get_settings()

app = FastAPI(title="TFA Mutual Fund AI Assistant API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(
        {
            settings.resolved_frontend_url,
            settings.frontend_origin,
            "http://127.0.0.1:3000",
            "http://localhost:3000",
        }
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(jobs.router)
app.include_router(webhooks.router)
app.include_router(funds.router)
