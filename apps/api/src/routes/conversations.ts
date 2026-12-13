import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import type { AIProviderId, GatewayAttachmentInput } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  AppError,
  createRateLimiter,
  sendSuccess,
  validateBody
} from "../middleware/security.js";
import { readStoredFile } from "../services/storage.js";

export const conversationsRouter = Router();

conversationsRouter.use(requireAuth);

const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 40,
  keyPrefix: "ai_chat"
});

const CreateConversationSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  projectId: z.string().optional().nullable(),
  mode: z.enum(["CHAT", "RESEARCH", "CREATIVE", "CODING"]).optional(),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional()
});

const UpdateConversationSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional(),
  isSaved: z.boolean().optional()
});

const SendMessageSchema = z.object({
  content: z.string().min(1).max(50_000),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional(),
  selectionPolicy: z.enum(["explicit", "auto"]).optional(),
  attachmentIds: z.array(z.string()).optional(),
  editMessageId: z.string().optional()
});

async function resolveAttachments(userId: string, attachmentIds: string[] = []): Promise<{
  gatewayInputs: GatewayAttachmentInput[];
  validIds: string[];
}> {
  if (attachmentIds.length === 0) return { gatewayInputs: [], validIds: [] };
  const prisma = getPrisma();
  const rows = await prisma.attachment.findMany({
    where: { id: { in: attachmentIds }, userId }
  });

  const gatewayInputs: GatewayAttachmentInput[] = [];
  for (const row of rows) {
    let base64Data: string | undefined;
    if (row.mimeType.startsWith("image/")) {
      try {
        const buf = await readStoredFile(row.storageKey);
        base64Data = buf.toString("base64");
      } catch {
        // Ignore missing disk asset gracefully
      }
    }
    gatewayInputs.push({
      filename: row.filename,
      mimeType: row.mimeType,
      base64Data,
      extractedText: row.extractedText ?? undefined
    });
  }

  return { gatewayInputs, validIds: rows.map((r) => r.id) };
}

conversationsRouter.get("/", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const savedOnly = req.query.saved === "true";
    const conversations = await getPrisma().conversation.findMany({
      where: {
        userId: req.authUser!.id,
        ...(savedOnly ? { isSaved: true } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { messages: { some: { content: { contains: q, mode: "insensitive" } } } }
              ]
            }
          : {})
      },
      orderBy: { updatedAt: "desc" },
      take: 100
    });
    sendSuccess(res, { conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post("/", validateBody(CreateConversationSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof CreateConversationSchema>;
    const prisma = getPrisma();

    if (body.projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: body.projectId, userId: req.authUser!.id }
      });
      if (!proj) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    }

    const conversation = await prisma.conversation.create({
      data: {
        userId: req.authUser!.id,
        projectId: body.projectId ?? null,
        title: body.title?.trim() || "New Conversation",
        mode: body.mode || "CHAT",
        provider: body.provider || "gemini",
        model: body.model || "gemini-3.5-flash-lite"
      }
    });
    sendSuccess(res, { conversation }, 201);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get("/:id", async (req, res, next) => {
  try {
    const conversation = await getPrisma().conversation.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          include: { attachments: true }
        }
      }
    });
    if (!conversation) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
    sendSuccess(res, { conversation });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get("/:id/export", async (req, res, next) => {
  try {
    const conversation = await getPrisma().conversation.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id },
      include: { messages: { orderBy: { createdAt: "asc" } } }
    });
    if (!conversation) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
    const markdown = [
      `# ${conversation.title}`,
      `Provider: ${conversation.provider} | Model: ${conversation.model}`,
      "",
      ...conversation.messages.map((m) => `### ${m.role}\n\n${m.content}\n`)
    ].join("\n");
    sendSuccess(res, { conversation, markdown });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.patch("/:id", validateBody(UpdateConversationSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.conversation.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");

    const body = req.body as z.infer<typeof UpdateConversationSchema>;
    const updated = await prisma.conversation.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title.trim() } : {}),
        ...(body.provider !== undefined ? { provider: body.provider } : {}),
        ...(body.model !== undefined ? { model: body.model } : {}),
        ...(body.isSaved !== undefined ? { isSaved: body.isSaved } : {})
      }
    });
    sendSuccess(res, { conversation: updated });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.delete("/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.conversation.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
    await prisma.conversation.delete({ where: { id: existing.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post(
  "/:id/stream",
  aiRateLimiter,
  validateBody(SendMessageSchema),
  async (req, res, next) => {
    try {
      const prisma = getPrisma();
      const userId = req.authUser!.id;
      const conversation = await prisma.conversation.findFirst({
        where: { id: String(req.params.id), userId },
        include: { messages: { orderBy: { createdAt: "asc" } } }
      });
      if (!conversation) {
        throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
      }

      const body = req.body as z.infer<typeof SendMessageSchema>;

      if (body.editMessageId) {
        const targetMsg = conversation.messages.find((m) => m.id === body.editMessageId);
        if (targetMsg) {
          await prisma.message.deleteMany({
            where: {
              conversationId: conversation.id,
              createdAt: { gte: targetMsg.createdAt }
            }
          });
        }
      }

      const { gatewayInputs, validIds } = await resolveAttachments(userId, body.attachmentIds);

      const userMessage = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: "USER",
          content: body.content
        }
      });

      if (validIds.length > 0) {
        await prisma.attachment.updateMany({
          where: { id: { in: validIds }, userId },
          data: { messageId: userMessage.id }
        });
      }

      if (conversation.title === "New Conversation") {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { title: body.content.slice(0, 64) }
        });
      }

      const history = await prisma.message.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: "asc" }
      });

      const gatewayMessages = history.map((m, idx) => ({
        role: m.role.toLowerCase() as "user" | "assistant" | "system",
        content: m.content,
        ...(idx === history.length - 1 && gatewayInputs.length > 0
          ? { attachments: gatewayInputs }
          : {})
      }));

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const provider = (body.provider || conversation.provider) as AIProviderId;
      const model = body.model || conversation.model;

      let finalAssistantContent = "";
      let finalUsage = { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 };
      let resolvedProvider = provider;
      let resolvedModel = model;

      for await (const event of gateway.stream({
        userId,
        module: "chat",
        provider,
        model,
        selectionPolicy: body.selectionPolicy ?? "explicit",
        systemPrompt:
          "You are AETHER AI, an independent, concise, accurate AI workspace assistant.",
        messages: gatewayMessages
      })) {
        if (event.type === "meta" && event.provider && event.model) {
          resolvedProvider = event.provider;
          resolvedModel = event.model;
        }
        if (event.type === "done" && event.content !== undefined) {
          finalAssistantContent = event.content;
          if (event.usage) {
            finalUsage = {
              inputTokens: event.usage.inputTokens,
              outputTokens: event.usage.outputTokens,
              estimatedCostUsd: event.usage.estimatedCostUsd
            };
          }
        }
        res.write(`data: ${JSON.stringify({ ...event, userMessageId: userMessage.id })}\n\n`);
      }

      if (finalAssistantContent) {
        const assistantMessage = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            role: "ASSISTANT",
            content: finalAssistantContent,
            provider: resolvedProvider,
            model: resolvedModel,
            inputTokens: finalUsage.inputTokens,
            outputTokens: finalUsage.outputTokens,
            estimatedCost: finalUsage.estimatedCostUsd
          }
        });
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { provider: resolvedProvider, model: resolvedModel, updatedAt: new Date() }
        });
        res.write(
          `data: ${JSON.stringify({ type: "saved", assistantMessageId: assistantMessage.id })}\n\n`
        );
      }

      res.end();
    } catch (err) {
      if (!res.headersSent) {
        return next(err);
      }
      const message = err instanceof Error ? err.message : "Streaming error";
      res.write(
        `data: ${JSON.stringify({ type: "error", error: { code: "STREAM_FAILED", message } })}\n\n`
      );
      res.end();
    }
  }
);

conversationsRouter.post("/:id/regenerate", aiRateLimiter, async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const conversation = await prisma.conversation.findFirst({
      where: { id: String(req.params.id), userId },
      include: { messages: { orderBy: { createdAt: "asc" } } }
    });
    if (!conversation) {
      throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
    }

    const lastMsg = conversation.messages[conversation.messages.length - 1];
    if (lastMsg?.role === "ASSISTANT") {
      await prisma.message.delete({ where: { id: lastMsg.id } });
    }

    const remaining = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "asc" }
    });
    if (remaining.length === 0) {
      throw new AppError(400, "NO_PROMPT", "No prompt found to regenerate.");
    }

    const provider = (req.body?.provider || conversation.provider) as AIProviderId;
    const model = req.body?.model || conversation.model;

    const result = await gateway.generate({
      userId,
      module: "chat",
      provider,
      model,
      selectionPolicy: "explicit",
      messages: remaining.map((m) => ({
        role: m.role.toLowerCase() as "user" | "assistant" | "system",
        content: m.content
      }))
    });

    const assistantMessage = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: "ASSISTANT",
        content: result.content,
        provider: result.provider,
        model: result.model,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        estimatedCost: result.usage.estimatedCostUsd
      }
    });

    sendSuccess(res, { message: assistantMessage, usage: result.usage });
  } catch (err) {
    next(err);
  }
});
