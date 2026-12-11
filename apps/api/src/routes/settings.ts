import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  maskApiKey,
  verifyPassword
} from "../lib/crypto.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody, writeAuditLog } from "../middleware/security.js";

export const settingsRouter = Router();

settingsRouter.use(requireAuth);

const UpdateProfileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  preferences: z
    .object({
      defaultProvider: z.enum(["gemini", "openai"]).optional(),
      defaultModel: z.string().optional(),
      streamResponses: z.boolean().optional()
    })
    .optional(),
  settings: z
    .object({
      theme: z.enum(["obsidian-violet", "midnight-cyan", "carbon-minimal"]).optional(),
      emailNotifications: z.boolean().optional(),
      agentNotifications: z.boolean().optional(),
      defaultProvider: z.enum(["gemini", "openai"]).optional(),
      defaultModel: z.string().optional(),
      streamResponses: z.boolean().optional()
    })
    .optional()
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128)
});

const SaveProviderKeySchema = z.object({
  provider: z.enum(["gemini", "openai"]),
  apiKey: z.string().min(10).max(300),
  defaultModel: z.string().max(80).optional(),
  isEnabled: z.boolean().optional().default(true)
});

settingsRouter.get("/", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const [settings, providerConfigs] = await Promise.all([
      prisma.userSettings.findUnique({ where: { userId } }),
      prisma.aIProviderConfiguration.findMany({
        where: { userId },
        select: {
          id: true,
          provider: true,
          maskedKey: true,
          defaultModel: true,
          isEnabled: true,
          lastTestedAt: true,
          lastTestStatus: true,
          updatedAt: true
        }
      })
    ]);

    sendSuccess(res, { settings, providerConfigs });
  } catch (err) {
    next(err);
  }
});

settingsRouter.get("/sessions", async (req, res, next) => {
  try {
    const sessions = await getPrisma().session.findMany({
      where: { userId: req.authUser!.id },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" }
    });
    sendSuccess(res, { sessions });
  } catch (err) {
    next(err);
  }
});

settingsRouter.patch("/profile", validateBody(UpdateProfileSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof UpdateProfileSchema>;

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.preferences ? { preferences: body.preferences as object } : {})
      },
      select: { id: true, email: true, name: true, role: true, preferences: true }
    });

    if (body.settings) {
      await prisma.userSettings.upsert({
        where: { userId },
        update: body.settings,
        create: { userId, ...body.settings }
      });
    }

    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post("/password", validateBody(ChangePasswordSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const body = req.body as z.infer<typeof ChangePasswordSchema>;
    const user = await prisma.user.findUnique({ where: { id: req.authUser!.id } });
    if (!user || !verifyPassword(body.currentPassword, user.passwordHash)) {
      throw new AppError(400, "INVALID_PASSWORD", "Current password is incorrect.");
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(body.newPassword) }
    });
    await writeAuditLog({
      userId: user.id,
      action: "PASSWORD_CHANGED",
      resource: "User",
      resourceId: user.id,
      ipAddress: req.ip
    });
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put("/providers", validateBody(SaveProviderKeySchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof SaveProviderKeySchema>;

    const encryptedKey = encryptSecret(body.apiKey.trim());
    const maskedKey = maskApiKey(body.apiKey.trim());

    const config = await prisma.aIProviderConfiguration.upsert({
      where: { userId_provider: { userId, provider: body.provider } },
      update: {
        encryptedKey,
        maskedKey,
        defaultModel: body.defaultModel || null,
        isEnabled: body.isEnabled
      },
      create: {
        userId,
        provider: body.provider,
        encryptedKey,
        maskedKey,
        defaultModel: body.defaultModel || null,
        isEnabled: body.isEnabled
      },
      select: {
        id: true,
        provider: true,
        maskedKey: true,
        defaultModel: true,
        isEnabled: true,
        lastTestedAt: true,
        lastTestStatus: true
      }
    });

    await writeAuditLog({
      userId,
      action: "PROVIDER_KEY_UPDATED",
      resource: "AIProviderConfiguration",
      resourceId: config.id,
      ipAddress: req.ip,
      metadata: { provider: body.provider }
    });

    sendSuccess(res, { providerConfig: config });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post("/providers/:provider/test", async (req, res, next) => {
  try {
    const provider = String(req.params.provider);
    if (provider !== "gemini" && provider !== "openai") {
      throw new AppError(400, "INVALID_PROVIDER", "Provider must be gemini or openai.");
    }
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const cfg = await prisma.aIProviderConfiguration.findUnique({
      where: { userId_provider: { userId, provider } }
    });

    const keyOverride = cfg?.encryptedKey ? decryptSecret(cfg.encryptedKey) : undefined;
    const adapter = gateway.getAdapter(provider);
    const model = cfg?.defaultModel || (provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash");

    let ok = false;
    let message = "";
    try {
      const testRes = await adapter.generate({
        model,
        messages: [{ role: "user", content: "Reply with OK." }],
        maxTokens: 8,
        apiKeyOverride: keyOverride
      });
      ok = Boolean(testRes.content);
      message = `Connected to ${provider}/${model}`;
    } catch (err) {
      message = err instanceof Error ? err.message : "Provider connection test failed.";
    }

    if (cfg) {
      await prisma.aIProviderConfiguration.update({
        where: { id: cfg.id },
        data: {
          lastTestedAt: new Date(),
          lastTestStatus: ok ? "OK" : `FAILED: ${message.slice(0, 120)}`
        }
      });
    }

    sendSuccess(res, { ok, provider, model, message });
  } catch (err) {
    next(err);
  }
});

settingsRouter.delete("/providers/:provider", async (req, res, next) => {
  try {
    const provider = String(req.params.provider);
    await getPrisma().aIProviderConfiguration.deleteMany({
      where: { userId: req.authUser!.id, provider }
    });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
