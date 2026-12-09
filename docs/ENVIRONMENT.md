# AETHER AI — Environment Configuration

Refer to `.env.example` at the repository root.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string for Prisma ORM |
| `SESSION_SECRET` | Yes | 32+ character random secret for HMAC-signed session cookies |
| `APP_URL` | Yes | Allowed CORS origin(s), e.g. `http://localhost:5173` or Vercel URL |
| `PORT` | No | Express API port (default `4000`) |
| `COOKIE_SECURE` | Prod | Set `true` in HTTPS production environments |
| `GOOGLE_API_KEY` | Optional* | Official Google Gemini API key |
| `OPENAI_API_KEY` | Optional* | Official OpenAI API key |
| `SEARCH_PROVIDER` | Optional | `none` (default), `tavily`, or `serper` |
| `TAVILY_API_KEY` / `SERPER_API_KEY` | Optional | Required if corresponding `SEARCH_PROVIDER` is enabled |
| `IMAGE_PROVIDER` | Optional | `none` (default) or `openai` (requires `OPENAI_API_KEY`) |
| `STORAGE_DRIVER` | Optional | `local` (default) or `s3` |
| `EXECUTION_SANDBOX_URL` | Optional | External isolated container runner URL for Coding Studio execution |

*At least one AI provider key (`GOOGLE_API_KEY` or `OPENAI_API_KEY`) is required for live AI generation.
