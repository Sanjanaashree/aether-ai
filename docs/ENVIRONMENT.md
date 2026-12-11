# AETHER AI — Environment Configuration

Refer to `.env.example` at the repository root.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string for Prisma ORM |
| `SESSION_SECRET` | Yes | 32+ character random secret for HMAC-signed session cookies & AES-256-GCM provider key encryption |
| `APP_URL` | Yes | Allowed CORS origin(s), e.g. `http://localhost:5173` or `https://aether-ai-three-henna.vercel.app` |
| `API_URL` | No | Backend API URL (`http://localhost:3001` in development) |
| `VITE_API_URL` | Prod | Public HTTPS backend origin for the Vite frontend (leave empty in local dev to use Vite proxy) |
| `PORT` | No | Express API port (default `3001`) |
| `COOKIE_SECURE` | Prod | Set `true` in HTTPS production environments (`SameSite=None; Secure`) |
| `GEMINI_API_KEY` | Optional* | Official Google Gemini API key (`GOOGLE_API_KEY` also accepted as fallback) |
| `GEMINI_MODEL` | Optional | Default Gemini model (`gemini-2.5-flash`) |
| `OPENAI_API_KEY` | Optional* | Official OpenAI API key |
| `OPENAI_MODEL` | Optional | Default OpenAI model (`gpt-4o-mini`) |
| `SEARCH_PROVIDER` | Optional | `none` (default), `tavily`, or `serper` |
| `TAVILY_API_KEY` / `SERPER_API_KEY` | Optional | Required if corresponding `SEARCH_PROVIDER` is enabled |
| `IMAGE_PROVIDER` | Optional | `none` (default) or `openai` (requires `OPENAI_API_KEY`) |
| `STORAGE_DRIVER` | Optional | `local` (default) or `s3` |
| `EXECUTION_SANDBOX_URL` | Optional | External isolated container runner URL for Coding Studio execution |

*At least one AI provider key (`GEMINI_API_KEY` or `OPENAI_API_KEY`, either in `.env` or encrypted per-user in Settings) is required for live AI generation.
