import { Router } from "express";
import { z } from "zod";
import { hashPassword, verifyPassword } from "../lib/crypto.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody } from "../middleware/security.js";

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
    .optional()
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128)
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
    const body = req.body as z.infer<typeof UpdateProfileSchema>;
    const user = await getPrisma().user.update({
      where: { id: req.authUser!.id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.preferences ? { preferences: body.preferences as object } : {})
      },
      select: { id: true, email: true, name: true, role: true, preferences: true }
    });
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
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});
