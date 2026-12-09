import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import { checkDatabaseHealth, getPrisma } from "../lib/prisma.js";
import { requireAdmin } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody, writeAuditLog } from "../middleware/security.js";

export const adminRouter = Router();

adminRouter.use(requireAdmin);

const UpdateUserSchema = z.object({
  role: z.enum(["USER", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional()
});

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      usageAgg,
      failedRequests,
      agentStats,
      providerHealth,
      dbHealth
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { lastActiveAt: { gte: dayAgo } } }),
      prisma.modelUsage.aggregate({
        _count: { id: true },
        _sum: { totalTokens: true, estimatedCost: true }
      }),
      prisma.modelUsage.count({ where: { success: false } }),
      prisma.agentTask.groupBy({
        by: ["status"],
        _count: { id: true }
      }),
      gateway.healthCheck(),
      checkDatabaseHealth()
    ]);

    sendSuccess(res, {
      metrics: {
        totalUsers,
        activeUsers,
        totalRequests: usageAgg._count.id,
        failedRequests,
        totalTokens: usageAgg._sum.totalTokens ?? 0,
        estimatedCostUsd: Number((usageAgg._sum.estimatedCost ?? 0).toFixed(6))
      },
      agentStats,
      providerHealth,
      databaseHealth: dbHealth
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/users", async (_req, res, next) => {
  try {
    const users = await getPrisma().user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        createdAt: true,
        lastActiveAt: true,
        subscription: true,
        _count: { select: { conversations: true, projects: true, modelUsages: true } }
      }
    });
    sendSuccess(res, { users });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/users/:id", validateBody(UpdateUserSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const body = req.body as z.infer<typeof UpdateUserSchema>;
    const targetId = String(req.params.id);
    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) throw new AppError(404, "USER_NOT_FOUND", "User not found.");

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(body.role ? { role: body.role } : {}),
        ...(body.status ? { status: body.status } : {})
      },
      select: { id: true, email: true, name: true, role: true, status: true }
    });

    await writeAuditLog({
      userId: req.authUser!.id,
      action: "ADMIN_USER_UPDATED",
      resource: "User",
      resourceId: target.id,
      ipAddress: req.ip,
      metadata: body
    });

    sendSuccess(res, { user: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/usage", async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const [byProvider, recent] = await Promise.all([
      prisma.modelUsage.groupBy({
        by: ["provider", "model"],
        _count: { id: true },
        _sum: { totalTokens: true, estimatedCost: true }
      }),
      prisma.modelUsage.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { user: { select: { email: true, name: true } } }
      })
    ]);
    sendSuccess(res, { byProvider, recent });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/models", async (_req, res, next) => {
  try {
    const [models, providers] = await Promise.all([
      Promise.resolve(gateway.listModels()),
      gateway.healthCheck()
    ]);
    sendSuccess(res, { models, providers });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/logs", async (_req, res, next) => {
  try {
    const logs = await getPrisma().auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 150,
      include: { user: { select: { email: true, name: true } } }
    });
    sendSuccess(res, { logs });
  } catch (err) {
    next(err);
  }
});
