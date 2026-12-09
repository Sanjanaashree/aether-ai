# AETHER AI — Deployment Guide

## 1. Managed PostgreSQL Setup
Provision a PostgreSQL database (Render PostgreSQL, Neon, Supabase, or RDS) and set `DATABASE_URL`.

Apply the production schema migration and initial seed:
```bash
npm run prisma:generate
npm run prisma:deploy -w @aether/api
npm run prisma:seed
```
Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before seeding in production.

## 2. Backend Deployment (Render / Node.js Host)
A `render.yaml` blueprint is included at the repository root:
- **Build Command**: `npm install && npm run prisma:generate && npm run build -w @aether/api`
- **Start Command**: `npm run prisma:deploy -w @aether/api && npm run start -w @aether/api`
- **Health Check**: `GET /api/health`

## 3. Frontend Deployment (Vercel)
`vercel.json` is configured at the repository root:
- **Build Command**: `npm run build -w @aether/web`
- **Output Directory**: `apps/web/dist`
- Set `VITE_API_BASE` to your deployed backend URL (e.g. `https://aether-api.onrender.com`) and ensure `APP_URL` on the backend matches your Vercel domain.
