import { Router } from "express";
import { z } from "zod";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess, validateBody } from "../middleware/security.js";
import { normalizeProjectPath } from "../services/sandbox.js";

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
  language: z.string().max(40).optional(),
  status: z.enum(["ACTIVE", "COMPLETED", "ARCHIVED"]).optional()
});

const UpsertFileSchema = z.object({
  path: z.string().min(1).max(300),
  content: z.string().max(500_000).default(""),
  mimeType: z.string().max(100).optional(),
  isFolder: z.boolean().optional()
});

projectsRouter.get("/", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const projects = await getPrisma().project.findMany({
      where: {
        userId: req.authUser!.id,
        ...(status && ["ACTIVE", "COMPLETED", "ARCHIVED"].includes(status)
          ? { status: status as "ACTIVE" | "COMPLETED" | "ARCHIVED" }
          : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } }
              ]
            }
          : {})
      },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { files: true, conversations: true, agentTasks: true } }
      }
    });
    sendSuccess(res, { projects });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post("/", validateBody(CreateProjectSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof CreateProjectSchema>;
    const starterContent = `// ${body.name}\n// Created in AETHER AI Project Workspace\n\nexport function greet(name: string): string {\n  return \`Hello, \${name} from ${body.name}\`;\n}\n`;
    const project = await getPrisma().project.create({
      data: {
        userId: req.authUser!.id,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        language: body.language || "typescript",
        files: {
          create: [
            {
              path: "README.md",
              name: "README.md",
              folder: "/",
              mimeType: "text/markdown",
              content: `# ${body.name.trim()}\n\n${body.description?.trim() || "AETHER AI project workspace."}\n`,
              sizeBytes: 64
            },
            {
              path: "src/index.ts",
              name: "index.ts",
              folder: "/src",
              mimeType: "application/typescript",
              content: starterContent,
              sizeBytes: Buffer.byteLength(starterContent)
            }
          ]
        }
      },
      include: { files: true }
    });
    sendSuccess(res, { project }, 201);
  } catch (err) {
    next(err);
  }
});

projectsRouter.get("/:id", async (req, res, next) => {
  try {
    const project = await getPrisma().project.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id },
      include: {
        files: { orderBy: { path: "asc" } },
        conversations: { orderBy: { updatedAt: "desc" }, take: 20 },
        agentTasks: { orderBy: { updatedAt: "desc" }, take: 20 }
      }
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    sendSuccess(res, { project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.patch("/:id", validateBody(CreateProjectSchema.partial()), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.project.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const body = req.body as Partial<z.infer<typeof CreateProjectSchema>>;
    const project = await prisma.project.update({
      where: { id: existing.id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
        ...(body.language ? { language: body.language } : {}),
        ...(body.status ? { status: body.status } : {})
      }
    });
    sendSuccess(res, { project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete("/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const existing = await prisma.project.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!existing) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    await prisma.project.delete({ where: { id: existing.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

projectsRouter.put("/:id/files", validateBody(UpsertFileSchema), async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const project = await prisma.project.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const body = req.body as z.infer<typeof UpsertFileSchema>;
    let safePath: string;
    try {
      safePath = normalizeProjectPath(body.path);
    } catch {
      throw new AppError(400, "INVALID_PATH", "Invalid project file path.");
    }

    const name = safePath.split("/").pop() || safePath;
    const folder = safePath.includes("/") ? `/${safePath.split("/").slice(0, -1).join("/")}` : "/";
    const sizeBytes = Buffer.byteLength(body.content, "utf8");

    const file = await prisma.projectFile.upsert({
      where: { projectId_path: { projectId: project.id, path: safePath } },
      update: {
        content: body.content,
        sizeBytes,
        mimeType: body.mimeType || "text/plain",
        version: { increment: 1 }
      },
      create: {
        projectId: project.id,
        path: safePath,
        name,
        folder,
        content: body.content,
        sizeBytes,
        mimeType: body.mimeType || "text/plain",
        isFolder: body.isFolder ?? false
      }
    });

    await prisma.project.update({
      where: { id: project.id },
      data: { version: { increment: 1 }, updatedAt: new Date() }
    });

    sendSuccess(res, { file });
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete("/:id/files/:fileId", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const file = await prisma.projectFile.findFirst({
      where: {
        id: String(req.params.fileId),
        projectId: String(req.params.id),
        project: { userId: req.authUser!.id }
      }
    });
    if (!file) throw new AppError(404, "FILE_NOT_FOUND", "Project file not found.");
    await prisma.projectFile.delete({ where: { id: file.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

projectsRouter.get("/:id/export", async (req, res, next) => {
  try {
    const project = await getPrisma().project.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id },
      include: { files: { orderBy: { path: "asc" } } }
    });
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    sendSuccess(res, {
      exportedAt: new Date().toISOString(),
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        version: project.version,
        files: project.files.map((f) => ({ path: f.path, content: f.content }))
      }
    });
  } catch (err) {
    next(err);
  }
});
