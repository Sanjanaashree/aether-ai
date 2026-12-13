import { config as loadDotenv } from "dotenv";
import path from "node:path";
import { z } from "zod";

loadDotenv({ path: path.resolve(process.cwd(), ".env") });
loadDotenv({ path: path.resolve(process.cwd(), "../../.env") });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  APP_URL: z.string().default("http://localhost:5173"),
  API_URL: z.string().default("http://localhost:3001"),
  DATABASE_URL: z.string().optional().default(""),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default("dev-only-insecure-session-secret-change-in-prod"),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GOOGLE_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_MODEL: z.string().optional().default("gpt-4o-mini"),
  SEARCH_PROVIDER: z.enum(["none", "tavily", "serper"]).default("none"),
  TAVILY_API_KEY: z.string().optional().default(""),
  SERPER_API_KEY: z.string().optional().default(""),
  IMAGE_PROVIDER: z.enum(["none", "openai"]).default("none"),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  UPLOAD_DIR: z.string().default("./uploads"),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(20),
  S3_ENDPOINT: z.string().optional().default(""),
  S3_REGION: z.string().optional().default("us-east-1"),
  S3_BUCKET: z.string().optional().default(""),
  S3_ACCESS_KEY_ID: z.string().optional().default(""),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(""),
  EXECUTION_SANDBOX_URL: z.string().optional().default(""),
  EXECUTION_SANDBOX_TOKEN: z.string().optional().default(""),
  REDIS_URL: z.string().optional().default("")
});

const parsed = EnvSchema.parse(process.env);

export const env = {
  ...parsed,
  GEMINI_API_KEY: parsed.GEMINI_API_KEY || parsed.GOOGLE_API_KEY
};

export const capabilities = {
  hasDatabase: () => Boolean(env.DATABASE_URL.trim() || process.env.DATABASE_URL?.trim()),
  hasGoogle: () => env.GEMINI_API_KEY.trim().length > 0,
  hasOpenAI: () => env.OPENAI_API_KEY.trim().length > 0,
  hasSearch: () =>
    (env.SEARCH_PROVIDER === "tavily" && env.TAVILY_API_KEY.trim().length > 0) ||
    (env.SEARCH_PROVIDER === "serper" && env.SERPER_API_KEY.trim().length > 0),
  hasImageGen: () =>
    env.IMAGE_PROVIDER === "openai" && env.OPENAI_API_KEY.trim().length > 0,
  hasExecutionSandbox: () => env.EXECUTION_SANDBOX_URL.trim().length > 0,
  hasS3: () =>
    env.STORAGE_DRIVER === "s3" &&
    env.S3_BUCKET.trim().length > 0 &&
    env.S3_ACCESS_KEY_ID.trim().length > 0 &&
    env.S3_SECRET_ACCESS_KEY.trim().length > 0
};
