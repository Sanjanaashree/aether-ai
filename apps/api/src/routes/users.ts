import { Router } from "express";
import { z } from "zod";
import { verifyPassword } from "../lib/crypto.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth, SESSION_COOKIE_NAME } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody, writeAuditLog } from "../middleware/security.js";

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get("/export", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const [user, projects, conversations, creativeItems, researchNotes, workflows] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, email: true, name: true, role: true, createdAt: true }
        }),
        prisma.project.findMany({ where: { userId }, include: { files: true } }),
        prisma.conversation.findMany({ where: { userId }, include: { messages: true } }),
        prisma.creativeItem.findMany({ where: { userId } }),
        prisma.researchReport.findMany({ where: { userId } }),
        prisma.workflow.findMany({ where: { userId } })
      ]);

    sendSuccess(res, {
      exportedAt: new Date().toISOString(),
      user,
      projects,
      conversations,
      creativeItems,
      researchNotes,
      workflows
    });
  } catch (err) {
    next(err);
  }
});

const DeleteAccountSchema = z.object({
  password: z.string().min(1)
});

usersRouter.delete("/me", validateBody(DeleteAccountSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const { password } = req.body as z.infer<typeof DeleteAccountSchema>;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new AppError(400, "INVALID_PASSWORD", "Incorrect password.");
    }

    await writeAuditLog({
      userId,
      action: "ACCOUNT_DELETED",
      resource: "User",
      resourceId: userId,
      ipAddress: req.ip
    });

    await prisma.user.delete({ where: { id: userId } });
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
