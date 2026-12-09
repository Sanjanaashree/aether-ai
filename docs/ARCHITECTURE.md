# AETHER AI — Architecture

## System Overview
```
React + Vite SPA (apps/web)
        │  HTTP + Credentials Cookie + SSE
        ▼
Express + TypeScript API (apps/api)
  ├── Auth & RBAC Middleware (scrypt + HMAC-SHA256 HTTP-only Session)
  ├── Security Middleware (Helmet, CORS, Rate Limiting, Zod, AuditLog)
  ├── Central AI Model Gateway (src/gateway/)
  │     ├── Request Classifier & Capability Registry
  │     ├── Explicit Pinning vs Auto Selection Policy
  │     ├── Gemini Adapter (@google/generative-ai)
  │     ├── OpenAI Adapter (openai)
  │     └── Usage & Cost Telemetry (ModelUsage)
  ├── Studios & Services
  │     ├── Chat & Multimodal Attachments (/api/conversations, /api/files)
  │     ├── Research Lab (/api/research + Search Boundary)
  │     ├── Creative Studio (/api/creative + Image Provider Gate)
  │     ├── Coding Studio (/api/coding + Isolated Sandbox Boundary)
  │     ├── Agent Studio (/api/agents + Approval-Gated ToolRuns)
  │     └── Project Workspaces (/api/projects)
  └── Admin Control Plane (/api/admin)
        │
        ▼
PostgreSQL + Prisma ORM (16 Relational Tables)
```

## Key Design Principles
1. **No Silent Provider Fallback**: Explicit provider/model selections never silently switch providers if a key is missing.
2. **No Fabricated Results**: Research Lab web search and Creative image generation clearly report unconfigured providers instead of mocking live data.
3. **Code Execution Isolation**: Arbitrary user code is strictly blocked on the Express host; execution requires an external `EXECUTION_SANDBOX_URL` worker.
4. **Approval-Gated Agents**: External or mutating tool runs (`create_project_file`, `propose_file_edit`, `web_search`) transition tasks to `AWAITING_APPROVAL` until explicitly approved by the owning user.
