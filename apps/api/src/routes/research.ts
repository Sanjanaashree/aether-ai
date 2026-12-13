import { Router } from "express";
import { z } from "zod";
import { gateway } from "../gateway/gateway.js";
import type { AIProviderId } from "../gateway/types.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody } from "../middleware/security.js";
import { executeWebSearch } from "../services/search.js";

export const researchRouter = Router();

researchRouter.use(requireAuth);

const ResearchSchema = z.object({
  question: z.string().min(3).max(5000),
  provider: z.enum(["gemini", "openai"]).optional(),
  model: z.string().optional(),
  attachmentIds: z.array(z.string()).optional(),
  includeComparison: z.boolean().optional()
});

researchRouter.get("/status", async (_req, res) => {
  const probe = await executeWebSearch("probe", 1).catch(() => ({
    configured: false,
    provider: "none",
    results: [],
    configurationMessage: "Search provider unavailable."
  }));
  sendSuccess(res, {
    searchConfigured: probe.configured,
    searchProvider: probe.provider,
    configurationMessage: probe.configurationMessage || null
  });
});

researchRouter.get("/", async (req, res, next) => {
  try {
    const reports = await getPrisma().researchReport.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: "desc" },
      take: 50
    });
    sendSuccess(res, { reports });
  } catch (err) {
    next(err);
  }
});

researchRouter.post("/", validateBody(ResearchSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const userId = req.authUser!.id;
    const body = req.body as z.infer<typeof ResearchSchema>;

    const searchRes = await executeWebSearch(body.question, 6);

    let attachedDocsContext = "";
    if (body.attachmentIds?.length) {
      const files = await prisma.attachment.findMany({
        where: { id: { in: body.attachmentIds }, userId }
      });
      attachedDocsContext = files
        .map((f) => `[Document: ${f.filename}]\n${f.extractedText || "(binary/non-text file)"}`)
        .join("\n\n");
    }

    const sourcesContext = searchRes.configured
      ? searchRes.results
          .map(
            (r, i) =>
              `[${i + 1}] ${r.title} (${r.url})\nSnippet: ${r.snippet}`
          )
          .join("\n\n")
      : "NO LIVE WEB SEARCH PROVIDER CONFIGURED. Do NOT invent or fabricate external URLs or citations.";

    const prompt = [
      `Research Question: ${body.question}`,
      "",
      "Retrieved Web Sources:",
      sourcesContext,
      "",
      attachedDocsContext ? `User Attached Documents:\n${attachedDocsContext}` : "",
      "",
      "Produce a structured research report with clearly separated sections:",
      "1. Research Plan (sub-questions investigated)",
      "2. Retrieved Source Findings (strictly from the retrieved sources or attached documents above; if none were retrieved, state clearly that no live web search results were available)",
      "3. AI Synthesis & Conclusions (clearly labeled as AI-generated analysis)",
      body.includeComparison ? "4. Comparison Matrix (compare approaches/options in a markdown table)" : ""
    ]
      .filter(Boolean)
      .join("\n");

    const aiRes = await gateway.generate({
      userId,
      module: "research",
      provider: (body.provider || "gemini") as AIProviderId,
      model: body.model || "gemini-3.5-flash-lite",
      selectionPolicy: body.model ? "explicit" : "auto",
      classification: "research",
      systemPrompt:
        "You are AETHER Research Lab. Always distinguish retrieved facts from AI-generated conclusions and never fabricate citations.",
      messages: [{ role: "user", content: prompt }]
    });

    const citations = searchRes.results.map((r, i) => ({
      index: i + 1,
      title: r.title,
      url: r.url,
      verified: r.verified
    }));

    const report = await prisma.researchReport.create({
      data: {
        userId,
        question: body.question,
        planJson: {
          subQuestions: [body.question],
          searchProvider: searchRes.provider,
          configurationMessage: searchRes.configurationMessage || null
        } as object,
        sourcesJson: searchRes.results as unknown as object,
        citationsJson: citations as unknown as object,
        summary: aiRes.content,
        comparison: body.includeComparison ? "Included in report" : null,
        searchUsed: searchRes.configured,
        provider: aiRes.provider,
        model: aiRes.model
      }
    });

    sendSuccess(
      res,
      {
        report,
        searchStatus: {
          configured: searchRes.configured,
          provider: searchRes.provider,
          configurationMessage: searchRes.configurationMessage || null
        },
        usage: aiRes.usage
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

researchRouter.delete("/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.researchReport.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "REPORT_NOT_FOUND", "Research report not found.");
    await prisma.researchReport.delete({ where: { id: existing.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
