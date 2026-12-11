import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import type { AIProviderId } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  AppError,
  createUserNotification,
  sendSuccess,
  validateBody
} from "../middleware/security.js";

export const workflowsRouter = Router();
workflowsRouter.use(requireAuth);

const WorkflowStepSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(120),
  agentSlug: z.string().optional(),
  promptTemplate: z.string().min(1).max(8000),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional()
});

const CreateWorkflowSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(1000).optional(),
  steps: z.array(WorkflowStepSchema).min(1).max(10)
});

const RunWorkflowSchema = z.object({
  input: z.string().min(1).max(12000)
});

workflowsRouter.get("/", async (req, res, next) => {
  try {
    const workflows = await getPrisma().workflow.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { updatedAt: "desc" }
    });
    sendSuccess(res, { workflows });
  } catch (err) {
    next(err);
  }
});

workflowsRouter.post("/", validateBody(CreateWorkflowSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof CreateWorkflowSchema>;
    const workflow = await getPrisma().workflow.create({
      data: {
        userId: req.authUser!.id,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        stepsJson: body.steps as unknown as object,
        runsJson: [] as object
      }
    });
    sendSuccess(res, { workflow }, 201);
  } catch (err) {
    next(err);
  }
});

workflowsRouter.patch("/:id", validateBody(CreateWorkflowSchema.partial()), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.workflow.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");

    const body = req.body as Partial<z.infer<typeof CreateWorkflowSchema>>;
    const workflow = await prisma.workflow.update({
      where: { id: existing.id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
        ...(body.steps ? { stepsJson: body.steps as unknown as object } : {})
      }
    });
    sendSuccess(res, { workflow });
  } catch (err) {
    next(err);
  }
});

workflowsRouter.delete("/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.workflow.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
    await prisma.workflow.delete({ where: { id: existing.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

workflowsRouter.post("/:id/run", validateBody(RunWorkflowSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const workflow = await prisma.workflow.findFirst({
      where: { id: String(req.params.id), userId }
    });
    if (!workflow) throw new AppError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");

    const { input } = req.body as z.infer<typeof RunWorkflowSchema>;
    const steps = Array.isArray(workflow.stepsJson)
      ? (workflow.stepsJson as Array<z.infer<typeof WorkflowStepSchema>>)
      : [];

    const stepOutputs: Array<{ stepId: string; title: string; output: string }> = [];
    let currentInput = input;

    for (const step of steps) {
      const prompt = step.promptTemplate.replace(/\{\{input\}\}/g, currentInput);
      const aiRes = await gateway.generate({
        userId,
        module: "workflows",
        provider: (step.provider || "gemini") as AIProviderId,
        model: step.model,
        selectionPolicy: step.model ? "explicit" : "auto",
        classification: "agent",
        messages: [
          {
            role: "user",
            content: `${prompt}\n\nPrevious step context:\n${currentInput}`
          }
        ]
      });
      stepOutputs.push({ stepId: step.id, title: step.title, output: aiRes.content });
      currentInput = aiRes.content;
    }

    const existingRuns = Array.isArray(workflow.runsJson)
      ? (workflow.runsJson as Array<Record<string, unknown>>)
      : [];
    const runRecord = {
      id: `run_${Date.now()}`,
      executedAt: new Date().toISOString(),
      input,
      status: "COMPLETED",
      outputs: stepOutputs
    };

    const updated = await prisma.workflow.update({
      where: { id: workflow.id },
      data: {
        lastStatus: "COMPLETED",
        lastRunAt: new Date(),
        runsJson: [runRecord, ...existingRuns].slice(0, 20) as object
      }
    });

    await createUserNotification({
      userId,
      type: "SUCCESS",
      title: `Workflow "${workflow.name}" completed`,
      message: `Executed ${stepOutputs.length} sequential step(s) successfully.`,
      link: "/workflows"
    });

    sendSuccess(res, { workflow: updated, run: runRecord });
  } catch (err) {
    next(err);
  }
});
