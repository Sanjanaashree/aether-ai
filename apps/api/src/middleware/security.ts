import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodSchema } from "zod";
import { getPrisma } from "../lib/prisma.js";

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({ ok: true, data });
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new AppError(400, "VALIDATION_ERROR", "Invalid request payload", err.flatten())
        );
      }
      next(err);
    }
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const identity = req.authUser?.id || req.ip || "anonymous";
    const key = `${options.keyPrefix}:${identity}`;
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }
    if (existing.count >= options.max) {
      res.setHeader("Retry-After", Math.ceil((existing.resetAt - now) / 1000));
      return next(
        new AppError(429, "RATE_LIMITED", "Too many requests. Please slow down and try again.")
      );
    }
    existing.count += 1;
    next();
  };
}

export async function writeAuditLog(params: {
  userId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await getPrisma().auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        resource: params.resource,
        resourceId: params.resourceId ?? null,
        ipAddress: params.ipAddress ?? null,
        metadata: (params.metadata ?? {}) as object
      }
    });
  } catch {
    // Audit log failure must not crash primary request handling
  }
}

export async function createUserNotification(params: {
  userId: string;
  type?: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  title: string;
  message: string;
  link?: string;
}): Promise<void> {
  try {
    await getPrisma().notification.create({
      data: {
        userId: params.userId,
        type: params.type ?? "INFO",
        title: params.title,
        message: params.message,
        link: params.link ?? null
      }
    });
  } catch {
    // Notification failure must not crash primary request
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      }
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.flatten()
      }
    });
  }

  const rawMsg = err instanceof Error ? err.message : "Internal server error";
  const errName = err instanceof Error ? err.name : "";

  if (
    errName.includes("PrismaClientInitializationError") ||
    rawMsg.includes("Environment variable not found: DATABASE_URL") ||
    rawMsg.includes("Can't reach database server") ||
    rawMsg.includes("does not exist in the current database")
  ) {
    return res.status(503).json({
      ok: false,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message:
          "PostgreSQL database is unavailable or unmigrated. Verify DATABASE_URL in .env and run Prisma migrations."
      }
    });
  }

  return res.status(500).json({
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: process.env.NODE_ENV === "production" ? "Internal server error" : rawMsg
    }
  });
}
