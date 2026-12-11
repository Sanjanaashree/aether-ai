import cors, { type CorsOptions } from "cors";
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
import { notificationsRouter } from "./routes/notifications.js";
import { projectsRouter } from "./routes/projects.js";
import { researchRouter } from "./routes/research.js";
import { settingsRouter } from "./routes/settings.js";
import { usersRouter } from "./routes/users.js";
import { workflowsRouter } from "./routes/workflows.js";

const PRODUCTION_FRONTEND_ORIGIN = "https://aether-ai-three-henna.vercel.app";

export function getAllowedOrigins(): string[] {
  const configured = env.APP_URL.split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return Array.from(
    new Set([...configured, "http://localhost:5173", PRODUCTION_FRONTEND_ORIGIN])
  );
}

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.set("trust proxy", 1);

  const corsOptions: CorsOptions = {
    origin(requestOrigin, callback) {
      if (!requestOrigin) {
        return callback(null, true);
      }
      const normalized = requestOrigin.trim().replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    optionsSuccessStatus: 204
  };

  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" }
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

  app.get("/", (_req, res) => {
    res.json({ ok: true, service: "aether-api", health: "/api/health" });
  });

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/gateway", gatewayRouter);
  app.use("/api/ai", gatewayRouter);
  app.use("/api/usage", gatewayRouter);
  app.use("/api/conversations", conversationsRouter);
  app.use("/api/chat", conversationsRouter);
  app.use("/api/files", filesRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api/research", researchRouter);
  app.use("/api/creative", creativeRouter);
  app.use("/api/coding", codingRouter);
  app.use("/api/agents", agentsRouter);
  app.use("/api/workflows", workflowsRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/admin", adminRouter);

  app.use(errorHandler);
  return app;
}
