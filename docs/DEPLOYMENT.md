# AETHER AI — Deployment Guide

## 1. Managed PostgreSQL Setup
Provision a PostgreSQL database (Render PostgreSQL, Neon, Supabase, or RDS) and copy its connection string to `DATABASE_URL`.

Apply the production schema migration and initial seed:
```bash
npm run prisma:generate
npm run prisma:deploy -w @aether/api
npm run prisma:seed
```
Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before seeding in production.

## 2. Backend Deployment (Render / Railway / Fly.io)
AETHER AI's Express backend (`apps/api`) must run on a persistent Node.js HTTPS host (do not rewrite `/api/*` in `vercel.json` to `https://onrender.com` or point `VITE_API_URL` at a `vercel.com` dashboard URL).

A `render.yaml` blueprint is included at the repository root:
- **Build Command**: `npm install && npm run prisma:generate && npm run build -w @aether/api`
- **Start Command**: `npm run prisma:deploy -w @aether/api && npm run start -w @aether/api`
- **Health Check**: `GET /api/health`

Required Backend Environment Variables:
- `NODE_ENV=production`
- `PORT=4000`
- `DATABASE_URL=<your-managed-postgres-url>`
- `SESSION_SECRET=<64-char-random-secret>`
- `COOKIE_SECURE=true`
- `APP_URL=https://aether-ai-three-henna.vercel.app`
- `GOOGLE_API_KEY=<your-google-key>` (optional but required for Gemini models)
- `OPENAI_API_KEY=<your-openai-key>` (optional but required for OpenAI models)

## 3. Frontend Deployment (Vercel)
`vercel.json` is configured at the repository root:
- **Build Command**: `npm run build -w @aether/web`
- **Output Directory**: `apps/web/dist`

Required Vercel Project Environment Variable:
- **Name**: `VITE_API_URL`
- **Value**: Your actual deployed HTTPS backend origin (for example `https://aether-ai-api.onrender.com` — **no trailing slash** and **never** a `https://vercel.com/...` dashboard URL).
- After setting `VITE_API_URL` in Vercel → Project Settings → Environment Variables, trigger a **Redeploy** so Vite embeds the updated value into the production bundle.
