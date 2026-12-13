import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import type { AIProviderId } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody } from "../middleware/security.js";
import {
  getSandboxStatus,
  normalizeProjectPath,
  runInIsolatedSandbox
} from "../services/sandbox.js";

export const codingRouter = Router();

codingRouter.use(requireAuth);

const AssistSchema = z.object({
  projectId: z.string(),
  action: z.enum(["generate", "explain", "debug", "review", "multi_file_edit"]),
  prompt: z.string().min(1).max(30_000),
  activeFilePath: z.string().optional(),
  errorLogs: z.string().optional(),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional()
});

const ApplyChangesSchema = z.object({
  projectId: z.string(),
  changes: z
    .array(
      z.object({
        path: z.string().min(1).max(300),
        content: z.string().max(500_000)
      })
    )
    .min(1)
    .max(20)
});

const ExecuteSchema = z.object({
  projectId: z.string(),
  entryFile: z.string().min(1),
  command: z.string().min(1).max(200)
});

codingRouter.get("/sandbox-status", (_req, res) => {
  sendSuccess(res, getSandboxStatus());
});

codingRouter.post("/assist", validateBody(AssistSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof AssistSchema>;

    const project = await prisma.project.findFirst({
      where: { id: body.projectId, userId },
      include: { files: { orderBy: { path: "asc" }, take: 25 } }
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const filesSnapshot = project.files
      .map((f) => `--- FILE: ${f.path} ---\n${f.content.slice(0, 8000)}`)
      .join("\n\n");

    const actionPrompts: Record<string, string> = {
      generate: "Generate clean, production-ready code for the request.",
      explain: "Explain how the selected code works, data flow, and edge cases.",
      debug: "Analyze the error and code, identify root cause, and propose a minimal safe fix.",
      review: "Perform a strict security, correctness, and code quality review.",
      multi_file_edit:
        'Propose multi-file changes. Include a JSON block wrapped in ```json-edits ... ``` matching [{"path":"relative/path.ts","content":"full updated file content"}] alongside your explanation.'
    };

    const aiRes = await gateway.generate({
      userId,
      module: "coding",
      provider: (body.provider || "gemini") as AIProviderId,
      model: body.model || "gemini-3.5-flash-lite",
      selectionPolicy: body.model ? "explicit" : "auto",
      classification: "coding",
      systemPrompt: `You are AETHER Coding Studio AI. ${actionPrompts[body.action]}`,
      messages: [
        {
          role: "user",
          content: [
            `Project: ${project.name} (${project.language || "typescript"})`,
            body.activeFilePath ? `Active file: ${body.activeFilePath}` : "",
            body.errorLogs ? `Error logs:\n${body.errorLogs}` : "",
            `Workspace Files:\n${filesSnapshot}`,
            `Task:\n${body.prompt}`
          ]
            .filter(Boolean)
            .join("\n\n")
        }
      ]
    });

    let proposedChanges: Array<{ path: string; content: string }> = [];
    const editMatch = aiRes.content.match(/```json-edits\s*([\s\S]*?)```/);
    if (editMatch) {
      try {
        const parsed = JSON.parse(editMatch[1]);
        if (Array.isArray(parsed)) {
          proposedChanges = parsed
            .filter((x) => typeof x?.path === "string" && typeof x?.content === "string")
            .map((x) => ({
              path: normalizeProjectPath(x.path),
              content: x.content
            }));
        }
      } catch {
        proposedChanges = [];
      }
    }

    sendSuccess(res, {
      response: aiRes.content,
      proposedChanges,
      provider: aiRes.provider,
      model: aiRes.model,
      usage: aiRes.usage
    });
  } catch (err) {
    next(err);
  }
});

codingRouter.post("/apply", validateBody(ApplyChangesSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof ApplyChangesSchema>;

    const project = await prisma.project.findFirst({
      where: { id: body.projectId, userId }
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const updatedFiles = [];
    for (const change of body.changes) {
      let safePath: string;
      try {
        safePath = normalizeProjectPath(change.path);
      } catch {
        throw new AppError(400, "INVALID_PATH", `Invalid file path: ${change.path}`);
      }
      const name = safePath.split("/").pop() || safePath;
      const folder = safePath.includes("/") ? `/${safePath.split("/").slice(0, -1).join("/")}` : "/";
      const file = await prisma.projectFile.upsert({
        where: { projectId_path: { projectId: project.id, path: safePath } },
        update: {
          content: change.content,
          sizeBytes: Buffer.byteLength(change.content),
          version: { increment: 1 }
        },
        create: {
          projectId: project.id,
          path: safePath,
          name,
          folder,
          content: change.content,
          sizeBytes: Buffer.byteLength(change.content)
        }
      });
      updatedFiles.push(file);
    }

    await prisma.project.update({
      where: { id: project.id },
      data: { version: { increment: 1 } }
    });

    sendSuccess(res, { updatedFiles });
  } catch (err) {
    next(err);
  }
});

codingRouter.post("/execute", validateBody(ExecuteSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const body = req.body as z.infer<typeof ExecuteSchema>;
    const project = await prisma.project.findFirst({
      where: { id: body.projectId, userId: req.authUser!.id },
      include: { files: true }
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const result = await runInIsolatedSandbox({
      projectId: project.id,
      language: project.language || "typescript",
      entryFile: body.entryFile,
      files: project.files.map((f) => ({ path: f.path, content: f.content })),
      command: body.command
    });

    sendSuccess(res, { execution: result });
  } catch (err) {
    next(err);
  }
});
