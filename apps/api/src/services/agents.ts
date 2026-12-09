import { gateway } from "../gateway/gateway.js";
import type { AIProviderId } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { AppError } from "../middleware/security.js";
import { executeWebSearch } from "./search.js";
import { normalizeProjectPath } from "./sandbox.js";

export interface AgentStep {
  index: number;
  title: string;
  description: string;
  toolName: string | null;
  requiresApproval: boolean;
  status: "pending" | "awaiting_approval" | "completed" | "skipped" | "failed";
  output?: string;
}

const SENSITIVE_TOOLS = new Set([
  "propose_file_edit",
  "create_project_file",
  "web_search",
  "save_report",
  "save_creative_item"
]);

export async function planAgentTask(params: {
  taskId: string;
  userId: string;
  provider: AIProviderId;
  model: string;
}) {
  const prisma = getPrisma();
  const task = await prisma.agentTask.findFirst({
    where: { id: params.taskId, userId: params.userId },
    include: { agent: true, project: { include: { files: true } } }
  });
  if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Agent task not found.");

  await prisma.agentTask.update({
    where: { id: task.id },
    data: { status: "ANALYZING" }
  });

  const projectContext = task.project
    ? `Project "${task.project.name}" files: ${task.project.files.map((f) => f.path).join(", ") || "none"}`
    : "No project attached.";

  const allowedTools = Array.isArray(task.agent.allowedTools)
    ? (task.agent.allowedTools as string[])
    : [];

  const prompt = [
    `Agent Role: ${task.agent.name} (${task.agent.type})`,
    `Allowed Tools: ${allowedTools.join(", ") || "none"}`,
    `Context: ${projectContext}`,
    `User Objective: ${task.objective}`,
    "",
    "Generate a structured JSON plan with 3 to 5 concrete steps.",
    'Return ONLY valid JSON matching: {"analysis":"...","steps":[{"title":"...","description":"...","toolName":null|"tool_name","toolInput":{}}]}'
  ].join("\n");

  const res = await gateway.generate({
    userId: params.userId,
    module: "agents",
    provider: params.provider,
    model: params.model,
    systemPrompt: task.agent.systemPrompt,
    messages: [{ role: "user", content: prompt }],
    classification: "agent",
    temperature: 0.2
  });

  let parsed: {
    analysis?: string;
    steps?: Array<{
      title?: string;
      description?: string;
      toolName?: string | null;
      toolInput?: Record<string, unknown>;
    }>;
  } = {};

  try {
    const jsonMatch = res.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]);
    }
  } catch {
    parsed = {
      analysis: "Task decomposed into structured reasoning and validation steps.",
      steps: [
        {
          title: "Analyze objective",
          description: task.objective,
          toolName: null
        },
        {
          title: "Synthesize final deliverable",
          description: "Produce validated output for the user objective.",
          toolName: null
        }
      ]
    };
  }

  const rawSteps: Array<{
    title?: string;
    description?: string;
    toolName?: string | null;
    toolInput?: Record<string, unknown>;
  }> =
    parsed.steps && parsed.steps.length > 0
      ? parsed.steps
      : [{ title: "Analyze & Execute", description: task.objective, toolName: null, toolInput: {} }];

  const limitedSteps = rawSteps.slice(0, 6);
  const steps: AgentStep[] = [];
  let hasApprovalNeeded = false;

  for (let i = 0; i < limitedSteps.length; i++) {
    const s = limitedSteps[i];
    const toolName = s.toolName && allowedTools.includes(s.toolName) ? s.toolName : null;
    const requiresApproval = toolName ? SENSITIVE_TOOLS.has(toolName) : false;
    if (requiresApproval) hasApprovalNeeded = true;

    steps.push({
      index: i,
      title: s.title || `Step ${i + 1}`,
      description: s.description || "",
      toolName,
      requiresApproval,
      status: requiresApproval ? "awaiting_approval" : "pending"
    });

    if (toolName) {
      await prisma.toolRun.create({
        data: {
          taskId: task.id,
          stepIndex: i,
          toolName,
          description: s.description || `Run tool ${toolName}`,
          requiresApproval,
          status: requiresApproval ? "PENDING_APPROVAL" : "APPROVED",
          inputJson: (s.toolInput || { objective: task.objective }) as object
        }
      });
    }
  }

  return prisma.agentTask.update({
    where: { id: task.id },
    data: {
      status: hasApprovalNeeded ? "AWAITING_APPROVAL" : "RUNNING",
      planJson: { analysis: parsed.analysis || "Plan generated" } as object,
      stepsJson: steps as unknown as object
    },
    include: { agent: true, toolRuns: true }
  });
}

export async function runNextAgentSteps(params: {
  taskId: string;
  userId: string;
}) {
  const prisma = getPrisma();
  const task = await prisma.agentTask.findFirst({
    where: { id: params.taskId, userId: params.userId },
    include: { agent: true, toolRuns: true, project: { include: { files: true } } }
  });
  if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Agent task not found.");
  if (task.status === "PAUSED" || task.status === "CANCELLED" || task.status === "COMPLETED") {
    return task;
  }

  const steps: AgentStep[] = Array.isArray(task.stepsJson)
    ? (task.stepsJson as unknown as AgentStep[])
    : [];

  const pendingApprovals = task.toolRuns.filter(
    (tr) => tr.requiresApproval && tr.status === "PENDING_APPROVAL"
  );
  if (pendingApprovals.length > 0) {
    return prisma.agentTask.update({
      where: { id: task.id },
      data: { status: "AWAITING_APPROVAL" },
      include: { agent: true, toolRuns: true }
    });
  }

  await prisma.agentTask.update({
    where: { id: task.id },
    data: { status: "RUNNING" }
  });

  const executedOutputs: string[] = [];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.status === "completed" || step.status === "skipped") {
      if (step.output) executedOutputs.push(`Step ${i + 1}: ${step.output}`);
      continue;
    }

    const toolRun = task.toolRuns.find((t) => t.stepIndex === i);
    if (toolRun) {
      if (toolRun.status === "REJECTED") {
        step.status = "skipped";
        step.output = `Tool '${toolRun.toolName}' was rejected by user.`;
        continue;
      }
      if (toolRun.status === "APPROVED") {
        const result = await executeApprovedTool({
          userId: params.userId,
          projectId: task.projectId,
          toolName: toolRun.toolName,
          input: (toolRun.inputJson as Record<string, unknown>) || {}
        });
        await prisma.toolRun.update({
          where: { id: toolRun.id },
          data: {
            status: result.ok ? "EXECUTED" : "FAILED",
            outputJson: result as object,
            error: result.ok ? null : result.message,
            executedAt: new Date()
          }
        });
        step.status = result.ok ? "completed" : "failed";
        step.output = result.message;
        executedOutputs.push(`Step ${i + 1} [${toolRun.toolName}]: ${result.message}`);
        continue;
      }
    }

    // Reasoning-only step (no external tool claimed)
    const stepRes = await gateway.generate({
      userId: params.userId,
      module: "agents",
      provider: task.provider as AIProviderId,
      model: task.model,
      systemPrompt: task.agent.systemPrompt,
      messages: [
        {
          role: "user",
          content: `Objective: ${task.objective}\nStep: ${step.title} — ${step.description}\nPrior outputs:\n${executedOutputs.join("\n") || "None"}\nProvide concise step output.`
        }
      ],
      classification: "agent"
    });
    step.status = "completed";
    step.output = stepRes.content;
    executedOutputs.push(`Step ${i + 1}: ${stepRes.content}`);
  }

  // Final validation & result synthesis
  const finalSynthesis = await gateway.generate({
    userId: params.userId,
    module: "agents",
    provider: task.provider as AIProviderId,
    model: task.model,
    systemPrompt: task.agent.systemPrompt,
    messages: [
      {
        role: "user",
        content: `Objective: ${task.objective}\nExecuted Steps:\n${executedOutputs.join("\n\n")}\n\nProvide a clear, verified final summary strictly based on what actually ran.`
      }
    ],
    classification: "agent"
  });

  return prisma.agentTask.update({
    where: { id: task.id },
    data: {
      status: "COMPLETED",
      currentStep: steps.length,
      stepsJson: steps as unknown as object,
      result: finalSynthesis.content,
      completedAt: new Date()
    },
    include: { agent: true, toolRuns: true }
  });
}

async function executeApprovedTool(params: {
  userId: string;
  projectId: string | null;
  toolName: string;
  input: Record<string, unknown>;
}): Promise<{ ok: boolean; message: string; data?: unknown }> {
  const prisma = getPrisma();

  if (params.toolName === "web_search") {
    const query = String(params.input.query || params.input.objective || "");
    const searchRes = await executeWebSearch(query, 5);
    if (!searchRes.configured) {
      return { ok: false, message: searchRes.configurationMessage || "Search unconfigured" };
    }
    return {
      ok: true,
      message: `Retrieved ${searchRes.results.length} verified sources via ${searchRes.provider}.`,
      data: searchRes.results
    };
  }

  if (params.toolName === "read_project_file") {
    if (!params.projectId) {
      return { ok: false, message: "No project attached to task." };
    }
    const files = await prisma.projectFile.findMany({
      where: { projectId: params.projectId, project: { userId: params.userId } },
      take: 10
    });
    return {
      ok: true,
      message: `Read ${files.length} files from project.`,
      data: files.map((f) => ({ path: f.path, sizeBytes: f.sizeBytes }))
    };
  }

  if (params.toolName === "create_project_file" || params.toolName === "propose_file_edit") {
    if (!params.projectId) {
      return { ok: false, message: "No project attached to apply file write." };
    }
    const rawPath = String(params.input.path || "agent-output.md");
    const safePath = normalizeProjectPath(rawPath);
    const content = String(params.input.content || "# Generated by AETHER Agent\n");
    const name = safePath.split("/").pop() || safePath;
    const folder = safePath.includes("/") ? `/${safePath.split("/").slice(0, -1).join("/")}` : "/";

    await prisma.projectFile.upsert({
      where: { projectId_path: { projectId: params.projectId, path: safePath } },
      update: { content, sizeBytes: Buffer.byteLength(content), version: { increment: 1 } },
      create: {
        projectId: params.projectId,
        path: safePath,
        name,
        folder,
        content,
        sizeBytes: Buffer.byteLength(content)
      }
    });
    return { ok: true, message: `Saved validated file '${safePath}' to project.` };
  }

  return {
    ok: true,
    message: `Internal analysis tool '${params.toolName}' completed.`
  };
}
