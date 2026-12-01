# TFA Production Deployment Guide

## 1. Supabase (Database & Auth)
- Apply all migrations in `supabase/migrations/` (`001_init.sql`, `002_mvp_hardening.sql`, `003_enrich_fund_data.sql`).
- In **Authentication → URL Configuration**, add your production Vercel URL:
  - Site URL: `https://<your-app>.vercel.app`
  - Redirect URLs: `https://<your-app>.vercel.app/auth/callback`

## 2. Frontend (`frontend/` on Vercel)
Set Root Directory to `frontend` and configure:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## 3. Backend (`backend/` on Railway / Render)
Set Root Directory to `backend` (uses `Dockerfile` / `railway.toml` / `Procfile`) and configure:
- `FRONTEND_ORIGIN` (e.g. `https://<your-app>.vercel.app`)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SEC_API_KEY`
- `GEMINI_API_KEY`
- `GROQ_API_KEY` (optional fallback)
- `LINE_CHANNEL_SECRET`
- `LINE_CHANNEL_ACCESS_TOKEN`
- `CRON_SECRET` (strong random secret for `/jobs/*` endpoints)

## 4. LINE Developers Console
- Set **Webhook URL** to `https://<your-backend-domain>/webhooks/line` and enable **Use webhook**.

## 5. GitHub Actions Daily Cron (`.github/workflows/daily-notify.yml`)
Add repository secrets:
- `BACKEND_URL` (`https://<your-backend-domain>`)
- `CRON_SECRET` (matching backend `CRON_SECRET`)
