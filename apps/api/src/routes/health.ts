import { Router } from "express";
import { capabilities } from "../config/env.js";
import { checkDatabaseHealth } from "../lib/prisma.js";
import { sendSuccess } from "../middleware/security.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const db = await checkDatabaseHealth();
  sendSuccess(res, {
    status: db.ok ? "healthy" : "degraded",
    service: "aether-api",
    timestamp: new Date().toISOString(),
    database: db,
    capabilities: {
      gemini: capabilities.hasGoogle(),
      openai: capabilities.hasOpenAI(),
      webSearch: capabilities.hasSearch(),
      imageGeneration: capabilities.hasImageGen(),
      executionSandbox: capabilities.hasExecutionSandbox(),
      s3Storage: capabilities.hasS3()
    }
  });
});
