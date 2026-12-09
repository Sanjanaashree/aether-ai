# AETHER AI

> **One Intelligence. Infinite Possibilities.**

AETHER AI is an independent full-stack AI workspace platform uniting conversational AI, citation-backed research, creative generation, Monaco-powered software engineering, project workspaces, approval-gated autonomous agents, and an admin control plane behind a single **AI Model Gateway**.

## Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, Zustand, Monaco Editor, React Markdown + Highlight.js
- **Backend**: Node.js 22, Express, TypeScript, Zod, Server-Sent Events (SSE), Official `@google/generative-ai` & `openai` SDKs
- **Database**: PostgreSQL + Prisma ORM

## Quick Start

1. Copy `.env.example` to `.env` (and `apps/api/.env` if running Prisma CLI directly).
2. Configure `DATABASE_URL`, `SESSION_SECRET`, and at least one AI key (`GOOGLE_API_KEY` or `OPENAI_API_KEY`).
3. Install & generate Prisma client:
   ```bash
   npm install
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```
4. Start dev servers:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000` (`GET /api/health`)

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Environment Configuration](docs/ENVIRONMENT.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Build Status](docs/BUILD_STATUS.md)
