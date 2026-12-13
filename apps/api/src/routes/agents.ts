import { Router } from "express";
import { z } from "zod";
import type { AIProviderId } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  AppError,
  createUserNotification,
  sendSuccess,
  validateBody,
  writeAuditLog
} from "../middleware/security.js";
import { planAgentTask, runNextAgentSteps } from "../services/agents.js";

export const agentsRouter = Router();

agentsRouter.use(requireAuth);

const CreateTaskSchema = z.object({
  agentSlug: z.string().min(1),
  title: z.string().min(2).max(160),
  objective: z.string().min(4).max(10_000),
  projectId: z.string().optional().nullable(),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional(),
  autoPlan: z.boolean().optional().default(true)
});

const DecisionSchema = z.object({
  decision: z.enum(["approve", "reject"])
});

const AgentPayloadSchema = z.object({
  name: z.string().min(2).max(100),
  type: z.enum(["RESEARCH", "CODING", "DEBUGGING", "WRITING", "PLANNING", "REVIEW"]),
  description: z.string().min(4).max(500),
  systemPrompt: z.string().min(5).max(8000),
  allowedTools: z.array(z.string()).default(["read_project_file"]),
  memoryJson: z.record(z.unknown()).optional()
});

agentsRouter.get("/catalog", async (req, res, next) => {
  try {
    const agents = await getPrisma().agent.findMany({
      where: {
        isActive: true,
        OR: [{ userId: null }, { userId: req.authUser!.id }]
      },
      orderBy: { name: "asc" }
    });
    sendSuccess(res, { agents });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post("/catalog", validateBody(AgentPayloadSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof AgentPayloadSchema>;
    const slugBase = body.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const agent = await getPrisma().agent.create({
      data: {
        userId: req.authUser!.id,
        slug: `${slugBase}-${Date.now().toString(36)}`,
        name: body.name.trim(),
        type: body.type,
        description: body.description.trim(),
        systemPrompt: body.systemPrompt.trim(),
        allowedTools: body.allowedTools as object,
        memoryJson: (body.memoryJson || {}) as object
      }
    });
    sendSuccess(res, { agent }, 201);
  } catch (err) {
    next(err);
  }
});

agentsRouter.patch("/catalog/:id", validateBody(AgentPayloadSchema.partial()), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.agent.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "AGENT_NOT_FOUND", "Custom agent not found.");
    const body = req.body as Partial<z.infer<typeof AgentPayloadSchema>>;
    const agent = await prisma.agent.update({
      where: { id: existing.id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.type ? { type: body.type } : {}),
        ...(body.description ? { description: body.description.trim() } : {}),
        ...(body.systemPrompt ? { systemPrompt: body.systemPrompt.trim() } : {}),
        ...(body.allowedTools ? { allowedTools: body.allowedTools as object } : {}),
        ...(body.memoryJson ? { memoryJson: body.memoryJson as object } : {})
      }
    });
    sendSuccess(res, { agent });
  } catch (err) {
    next(err);
  }
});

agentsRouter.delete("/catalog/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.agent.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "AGENT_NOT_FOUND", "Custom agent not found.");
    await prisma.agent.delete({ where: { id: existing.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

agentsRouter.get("/tasks", async (req, res, next) => {
  try {
    const tasks = await getPrisma().agentTask.findMany({
      where: { userId: req.authUser!.id },
      include: { agent: true, toolRuns: true, project: { select: { id: true, name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 50
    });
    sendSuccess(res, { tasks });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post("/tasks", validateBody(CreateTaskSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof CreateTaskSchema>;

    const agent = await prisma.agent.findUnique({ where: { slug: body.agentSlug } });
    if (!agent) throw new AppError(404, "AGENT_NOT_FOUND", "Agent type not found.");

    if (body.projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: body.projectId, userId }
      });
      if (!proj) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    }

    const provider = (body.provider || "gemini") as AIProviderId;
    const model = body.model || "gemini-3.5-flash-lite";

    const created = await prisma.agentTask.create({
      data: {
        userId,
        agentId: agent.id,
        projectId: body.projectId ?? null,
        title: body.title.trim(),
        objective: body.objective.trim(),
        status: "PENDING",
        provider,
        model
      },
      include: { agent: true, toolRuns: true }
    });

    if (!body.autoPlan) {
      return sendSuccess(res, { task: created }, 201);
    }

    const planned = await planAgentTask({
      taskId: created.id,
      userId,
      provider,
      model
    });

    // If no tools require approval, automatically run reasoning steps
    const finalTask =
      planned.status === "RUNNING"
        ? await runNextAgentSteps({ taskId: planned.id, userId })
        : planned;

    if (finalTask.status === "COMPLETED") {
      await createUserNotification({
        userId,
        type: "SUCCESS",
        title: `Agent completed: ${finalTask.title}`,
        message: "Task finished and validated output is ready.",
        link: "/agents"
      });
    } else if (finalTask.status === "AWAITING_APPROVAL") {
      await createUserNotification({
        userId,
        type: "WARNING",
        title: `Approval needed: ${finalTask.title}`,
        message: "Agent requested permission to run a sensitive tool.",
        link: "/agents"
      });
    }

    sendSuccess(res, { task: finalTask }, 201);
  } catch (err) {
    next(err);
  }
});

agentsRouter.post("/tasks/:id/run", async (req, res, next) => {
  try {
    const task = await runNextAgentSteps({
      taskId: String(req.params.id),
      userId: req.authUser!.id
    });
    sendSuccess(res, { task });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post(
  "/tasks/:id/tools/:toolRunId",
  validateBody(DecisionSchema),
  async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const userId = req.authUser!.id;
      const { decision } = req.body as z.infer<typeof DecisionSchema>;

      const task = await prisma.agentTask.findFirst({
        where: { id: String(req.params.id), userId }
      });
      if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Agent task not found.");

      const toolRun = await prisma.toolRun.findFirst({
        where: { id: String(req.params.toolRunId), taskId: task.id }
      });
      if (!toolRun) throw new AppError(404, "TOOL_RUN_NOT_FOUND", "Tool run not found.");

      await prisma.toolRun.update({
        where: { id: toolRun.id },
        data: {
          status: decision === "approve" ? "APPROVED" : "REJECTED",
          approvedBy: userId
        }
      });

      await writeAuditLog({
        userId,
        action: decision === "approve" ? "TOOL_RUN_APPROVED" : "TOOL_RUN_REJECTED",
        resource: "ToolRun",
        resourceId: toolRun.id,
        ipAddress: req.ip
      });

      const updatedTask = await runNextAgentSteps({ taskId: task.id, userId });
      sendSuccess(res, { task: updatedTask });
    } catch (err) {
      next(err);
    }
  }
);

agentsRouter.post("/tasks/:id/:action", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const action = String(req.params.action);
    if (!["pause", "resume", "cancel"].includes(action)) {
      throw new AppError(400, "INVALID_ACTION", "Unsupported task action.");
    }

    const task = await prisma.agentTask.findFirst({
      where: { id: String(req.params.id), userId }
    });
    if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Agent task not found.");

    const statusMap: Record<string, "PAUSED" | "RUNNING" | "CANCELLED"> = {
      pause: "PAUSED",
      resume: "RUNNING",
      cancel: "CANCELLED"
    };

    const updated = await prisma.agentTask.update({
      where: { id: task.id },
      data: { status: statusMap[action] },
      include: { agent: true, toolRuns: true }
    });

    if (action === "resume") {
      const progressed = await runNextAgentSteps({ taskId: task.id, userId });
      return sendSuccess(res, { task: progressed });
    }

    sendSuccess(res, { task: updated });
  } catch (err) {
    next(err);
  }
});
