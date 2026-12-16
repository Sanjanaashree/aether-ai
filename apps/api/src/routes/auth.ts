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
  createUserNotification,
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

function getSessionCookieOptions() {
  const isCrossSiteHttps = env.COOKIE_SECURE || env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: (isCrossSiteHttps ? "none" : "lax") as "none" | "lax",
    secure: isCrossSiteHttps,
    path: "/"
  };
}

function setSessionCookie(res: import("express").Response, signedToken: string) {
  res.cookie(SESSION_COOKIE_NAME, signedToken, {
    ...getSessionCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000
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
        preferences: {
          theme: "obsidian-violet",
          defaultProvider: "gemini",
          defaultModel: "gemini-3.5-flash-lite"
        },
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
    await createUserNotification({
      userId: user.id,
      type: "INFO",
      title: "Welcome to AETHER AI",
      message: "Your Intelligence OS workspace is ready. Configure API keys in Settings or start chatting.",
      link: "/settings"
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
    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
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

const ForgotPasswordSchema = z.object({
  email: z.string().email()
});

const ResetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(8).max(128)
});

authRouter.post("/forgot-password", authLimiter, validateBody(ForgotPasswordSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const { email } = req.body as z.infer<typeof ForgotPasswordSchema>;
    const normalized = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email: normalized } });

    let resetTokenPreview: string | undefined;
    const brevoKey = process.env.BREVO_API_KEY;
    const mailFrom = process.env.MAIL_FROM;

    if (user) {
      const rawToken = generateSessionToken();
      await prisma.verificationToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          type: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 60 * 60 * 1000)
        }
      });
      await writeAuditLog({
        userId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        resource: "User",
        resourceId: user.id,
        ipAddress: req.ip
      });

      if (brevoKey && mailFrom) {
        const appUrl = (process.env.APP_URL || "https://aether-ai-three-henna.vercel.app").replace(/\/+$/, "");
        const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
        try {
          const mailRes = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: {
              "accept": "application/json",
              "content-type": "application/json",
              "api-key": brevoKey
            },
            body: JSON.stringify({
              sender: { name: "AETHER AI", email: mailFrom },
              to: [{ email: user.email }],
              subject: "Reset your AETHER AI password",
              htmlContent: `<p>Click the link below to reset your AETHER AI password (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`
            })
          });
          if (!mailRes.ok) {
            console.error("Brevo email error:", mailRes.status, await mailRes.text());
          }
        } catch (mailErr) {
          console.error("Failed to send password reset email:", mailErr);
        }
      } else if (env.NODE_ENV !== "production") {
        resetTokenPreview = rawToken;
      }
    }

    sendSuccess(res, {
      message:
        brevoKey && mailFrom
          ? "If an account exists for that email, a password reset link has been sent to your inbox."
          : "If an account exists for that email, a password reset token has been generated. (SMTP email delivery requires mail provider configuration.)",
      ...(resetTokenPreview ? { devResetToken: resetTokenPreview } : {})
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/reset-password", authLimiter, validateBody(ResetPasswordSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const { token, newPassword } = req.body as z.infer<typeof ResetPasswordSchema>;
    const tokenHash = hashToken(token);
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash }
    });

    if (
      !record ||
      record.type !== "PASSWORD_RESET" ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new AppError(400, "INVALID_RESET_TOKEN", "Password reset token is invalid or expired.");
    }

    await prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: hashPassword(newPassword) }
    });
    await prisma.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() }
    });
    await prisma.session.deleteMany({ where: { userId: record.userId } });

    await writeAuditLog({
      userId: record.userId,
      action: "PASSWORD_RESET_COMPLETED",
      resource: "User",
      resourceId: record.userId,
      ipAddress: req.ip
    });

    sendSuccess(res, { reset: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/verify-email/request", requireAuth, async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const rawToken = generateSessionToken();
    await prisma.verificationToken.create({
      data: {
        userId: req.authUser!.id,
        tokenHash: hashToken(rawToken),
        type: "EMAIL_VERIFY",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      }
    });
    sendSuccess(res, {
      message: "Verification token generated. Configure SMTP for automated delivery.",
      ...(env.NODE_ENV !== "production" ? { devVerifyToken: rawToken } : {})
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/verify-email/confirm", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const token = String(req.body?.token || "");
    if (!token) throw new AppError(400, "TOKEN_REQUIRED", "Verification token required.");
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash: hashToken(token) }
    });
    if (
      !record ||
      record.type !== "EMAIL_VERIFY" ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new AppError(400, "INVALID_TOKEN", "Verification token is invalid or expired.");
    }
    await prisma.user.update({
      where: { id: record.userId },
      data: { emailVerified: true }
    });
    await prisma.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() }
    });
    sendSuccess(res, { verified: true });
  } catch (err) {
    next(err);
  }
});