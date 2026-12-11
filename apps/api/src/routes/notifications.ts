import { Router } from "express";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { sendSuccess } from "../middleware/security.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res, next) => {
  try {
    const notifications = await getPrisma().notification.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: "desc" },
      take: 50
    });
    const unreadCount = notifications.filter((n) => !n.read).length;
    sendSuccess(res, { notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch("/:id/read", async (req, res, next) => {
  try {
    await getPrisma().notification.updateMany({
      where: { id: String(req.params.id), userId: req.authUser!.id },
      data: { read: true }
    });
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/read-all", async (req, res, next) => {
  try {
    await getPrisma().notification.updateMany({
      where: { userId: req.authUser!.id, read: false },
      data: { read: true }
    });
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.delete("/", async (req, res, next) => {
  try {
    await getPrisma().notification.deleteMany({
      where: { userId: req.authUser!.id }
    });
    sendSuccess(res, { cleared: true });
  } catch (err) {
    next(err);
  }
});
