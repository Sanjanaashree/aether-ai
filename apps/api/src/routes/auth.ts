import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import {
  generateSessionToken,
  hashPassword,
  hashToken,
  signSessionToken,
  verifyPassword
} from "../lib/crypto.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth, SESSION_COOKIE_NAME } from "../middleware/auth.js";
import {
  AppError,
  createRateLimiter,
  sendSuccess,
  validateBody,
  writeAuditLog
} from "../middleware/security.js";

export const authRouter = Router();

const authLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 25,
  keyPrefix: "auth"
});

const RegisterSchema = z.object({
  email: z.string().email().max(180),
  name: z.string().min(2).max(80),
  password: z.string().min(8).max(128)
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

function setSessionCookie(res: import("express").Response, signedToken: string) {
  res.cookie(SESSION_COOKIE_NAME, signedToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE || env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/"
  });
}

authRouter.post("/register", authLimiter, validateBody(RegisterSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const { email, name, password } = req.body as z.infer<typeof RegisterSchema>;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists.");
    }

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name.trim(),
        passwordHash: hashPassword(password),
        role: "USER",
        subscription: {
          create: {
            tier: "FREE",
            monthlyTokenLimit: 250000
          }
        }
      }
    });

    const rawToken = generateSessionToken();
    const tokenHash = hashToken(rawToken);
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        userAgent: req.headers["user-agent"] || null,
        ipAddress: req.ip || null,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      }
    });

    setSessionCookie(res, signSessionToken(rawToken));
    await writeAuditLog({
      userId: user.id,
      action: "USER_REGISTERED",
      resource: "User",
      resourceId: user.id,
      ipAddress: req.ip
    });

    sendSuccess(
      res,
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role
        }
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", authLimiter, validateBody(LoginSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const { email, password } = req.body as z.infer<typeof LoginSchema>;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      await writeAuditLog({
        action: "LOGIN_FAILED",
        resource: "User",
        ipAddress: req.ip,
        metadata: { email: normalizedEmail }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    if (user.status !== "ACTIVE") {
      throw new AppError(403, "ACCOUNT_SUSPENDED", "This account has been suspended.");
    }

    const rawToken = generateSessionToken();
    const tokenHash = hashToken(rawToken);
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        userAgent: req.headers["user-agent"] || null,
        ipAddress: req.ip || null,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      }
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() }
    });

    setSessionCookie(res, signSessionToken(rawToken));
    await writeAuditLog({
      userId: user.id,
      action: "USER_LOGIN",
      resource: "Session",
      ipAddress: req.ip
    });

    sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    if (req.sessionTokenHash) {
      await getPrisma().session.deleteMany({
        where: { tokenHash: req.sessionTokenHash }
      });
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getPrisma().user.findUnique({
      where: { id: req.authUser!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        preferences: true,
        createdAt: true,
        subscription: true
      }
    });
    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
});
