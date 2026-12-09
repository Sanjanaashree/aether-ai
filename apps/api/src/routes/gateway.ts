import { Router } from "express";
import { gateway } from "../gateway/gateway.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { sendSuccess } from "../middleware/security.js";

export const gatewayRouter = Router();

gatewayRouter.get("/models", requireAuth, (_req, res) => {
  sendSuccess(res, { models: gateway.listModels() });
});

gatewayRouter.get("/health", requireAuth, async (_req, res, next) => {
  try {
    const providers = await gateway.healthCheck();
    sendSuccess(res, { providers });
  } catch (err) {
    next(err);
  }
});

gatewayRouter.get("/usage", requireAuth, async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const [agg, subscription, recent] = await Promise.all([
      prisma.modelUsage.aggregate({
        where: { userId },
        _sum: { totalTokens: true, estimatedCost: true },
        _count: { id: true }
      }),
      prisma.subscription.findUnique({ where: { userId } }),
      prisma.modelUsage.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20
      })
    ]);

    sendSuccess(res, {
      totalRequests: agg._count.id,
      totalTokens: agg._sum.totalTokens ?? 0,
      estimatedCostUsd: Number((agg._sum.estimatedCost ?? 0).toFixed(6)),
      monthlyTokenLimit: subscription?.monthlyTokenLimit ?? 250000,
      tier: subscription?.tier ?? "FREE",
      recent
    });
  } catch (err) {
    next(err);
  }
});
