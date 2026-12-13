import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import type { AIProviderId } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody } from "../middleware/security.js";
import { generateImageAsset, getImageProviderStatus } from "../services/image.js";

export const creativeRouter = Router();

creativeRouter.use(requireAuth);

const CreativeTextSchema = z.object({
  category: z.enum([
    "article",
    "blog",
    "email",
    "brainstorm",
    "rewrite",
    "summarize",
    "translate",
    "social",
    "document",
    "presentation"
  ]),
  title: z.string().min(1).max(160),
  prompt: z.string().min(1).max(25_000),
  tone: z.string().max(60).optional(),
  targetLanguage: z.string().max(60).optional(),
  projectId: z.string().optional().nullable(),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional()
});

const CreativeImageSchema = z.object({
  title: z.string().min(1).max(160),
  prompt: z.string().min(3).max(4000),
  size: z.enum(["1024x1024", "1792x1024", "1024x1792"]).optional(),
  projectId: z.string().optional().nullable()
});

creativeRouter.get("/capabilities", (_req, res) => {
  sendSuccess(res, { image: getImageProviderStatus() });
});

creativeRouter.get("/documents", async (req, res, next) => {
  try {
    const documents = await getPrisma().generatedFile.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: "desc" },
      take: 60
    });
    sendSuccess(res, { documents });
  } catch (err) {
    next(err);
  }
});

creativeRouter.get("/", async (req, res, next) => {
  try {
    const items = await getPrisma().creativeItem.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: "desc" },
      take: 60
    });
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
});

creativeRouter.post("/generate", validateBody(CreativeTextSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof CreativeTextSchema>;

    const instructionByCat: Record<string, string> = {
      article: "Write a well-structured, publication-grade article.",
      blog: "Write an engaging, SEO-friendly blog post with clear headings.",
      email: "Draft a clear, persuasive, ready-to-send email with subject line.",
      brainstorm: "Generate structured, high-leverage ideas grouped by theme.",
      rewrite: "Rewrite the provided text to improve clarity, flow, and impact.",
      summarize: "Provide a concise, accurate executive summary with key takeaways.",
      translate: `Translate accurately into ${body.targetLanguage || "English"} preserving meaning and tone.`,
      social: "Create tailored social media posts with strong hooks and concise copy.",
      document: "Generate a clean, formal structured document.",
      presentation: "Create a slide-by-slide presentation outline with speaker notes."
    };

    const aiRes = await gateway.generate({
      userId,
      module: "creative",
      provider: (body.provider || "gemini") as AIProviderId,
      model: body.model || "gemini-3.5-flash-lite",
      selectionPolicy: body.model ? "explicit" : "auto",
      classification: "creative",
      systemPrompt: `You are AETHER Creative Studio. ${instructionByCat[body.category]} ${
        body.tone ? `Tone: ${body.tone}.` : ""
      }`,
      messages: [{ role: "user", content: `Title: ${body.title}\n\n${body.prompt}` }]
    });

    const item = await prisma.creativeItem.create({
      data: {
        userId,
        projectId: body.projectId ?? null,
        category: body.category,
        title: body.title.trim(),
        prompt: body.prompt,
        content: aiRes.content,
        provider: aiRes.provider,
        model: aiRes.model
      }
    });

    try {
      await prisma.generatedFile.create({
        data: {
          userId,
          projectId: body.projectId ?? null,
          sourceModule: "creative",
          title: body.title.trim(),
          filename: `${body.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`,
          content: aiRes.content
        }
      });
    } catch {
      // Optional GeneratedFile mirror
    }

    sendSuccess(res, { item, usage: aiRes.usage }, 201);
  } catch (err) {
    next(err);
  }
});

creativeRouter.post("/image", validateBody(CreativeImageSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof CreativeImageSchema>;
    const img = await generateImageAsset({
      prompt: body.prompt,
      size: body.size
    });

    const item = await getPrisma().creativeItem.create({
      data: {
        userId: req.authUser!.id,
        projectId: body.projectId ?? null,
        category: "image",
        title: body.title.trim(),
        prompt: body.prompt,
        content: img.revisedPrompt || body.prompt,
        imageUrl: img.url,
        provider: "openai",
        model: "dall-e-3"
      }
    });

    sendSuccess(res, { item }, 201);
  } catch (err) {
    next(err);
  }
});

creativeRouter.delete("/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.creativeItem.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "ITEM_NOT_FOUND", "Creative item not found.");
    await prisma.creativeItem.delete({ where: { id: existing.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
