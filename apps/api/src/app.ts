import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { attachSession } from "./middleware/auth.js";
import { createRateLimiter, errorHandler } from "./middleware/security.js";
import { adminRouter } from "./routes/admin.js";
import { agentsRouter } from "./routes/agents.js";
import { authRouter } from "./routes/auth.js";
import { codingRouter } from "./routes/coding.js";
import { conversationsRouter } from "./routes/conversations.js";
import { creativeRouter } from "./routes/creative.js";
import { filesRouter } from "./routes/files.js";
import { gatewayRouter } from "./routes/gateway.js";
import { healthRouter } from "./routes/health.js";
import { projectsRouter } from "./routes/projects.js";
import { researchRouter } from "./routes/research.js";
import { settingsRouter } from "./routes/settings.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.APP_URL.split(",").map((s) => s.trim()),
      credentials: true
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(
    createRateLimiter({
      windowMs: 60_000,
      max: 240,
      keyPrefix: "global"
    })
  );
  app.use(attachSession);

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/gateway", gatewayRouter);
  app.use("/api/conversations", conversationsRouter);
  app.use("/api/files", filesRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api/research", researchRouter);
  app.use("/api/creative", creativeRouter);
  app.use("/api/coding", codingRouter);
  app.use("/api/agents", agentsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/admin", adminRouter);

  app.use(errorHandler);
  return app;
}
