import type { NextFunction, Request, Response } from "express";
import { hashToken, verifySignedSessionToken } from "../lib/crypto.js";
import { getPrisma } from "../lib/prisma.js";
import { AppError } from "./security.js";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      sessionTokenHash?: string;
    }
  }
}

export const SESSION_COOKIE_NAME = "aether_session";

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export async function attachSession(req: Request, _res: Response, next: NextFunction) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const authHeader = req.headers.authorization;
    const rawCookie = cookies[SESSION_COOKIE_NAME];
    const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    const signedToken = rawCookie || bearer;

    if (!signedToken) return next();

    const rawToken = verifySignedSessionToken(signedToken);
    if (!rawToken) return next();

    const tokenHash = hashToken(rawToken);
    const session = await getPrisma().session.findUnique({
      where: { tokenHash },
      include: { user: true }
    });

    if (!session || session.expiresAt <= new Date()) {
      return next();
    }

    if (session.user.status !== "ACTIVE") {
      return next();
    }

    req.authUser = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      status: session.user.status
    };
    req.sessionTokenHash = tokenHash;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    return next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    return next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
  }
  if (req.authUser.role !== "ADMIN") {
    return next(new AppError(403, "FORBIDDEN", "Administrator access required"));
  }
  next();
}
