import { Router } from "express";
import multer from "multer";
import { env } from "../config/env.js";
import { getPrisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../middleware/security.js";
import {
  deleteStoredFile,
  readStoredFile,
  saveUploadedBuffer,
  validateUploadedFile
} from "../services/storage.js";

export const filesRouter = Router();

filesRouter.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 }
});

filesRouter.get("/", async (req, res, next) => {
  try {
    const files = await getPrisma().attachment.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: "desc" },
      take: 100
    });
    sendSuccess(res, { files });
  } catch (err) {
    next(err);
  }
});

filesRouter.post("/upload", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, "FILE_REQUIRED", "No file provided.");
    }
    validateUploadedFile(req.file);

    const { storageKey, extractedText } = await saveUploadedBuffer({
      userId: req.authUser!.id,
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
      buffer: req.file.buffer
    });

    const attachment = await getPrisma().attachment.create({
      data: {
        userId: req.authUser!.id,
        filename: req.file.originalname,
        storageKey,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        extractedText
      }
    });

    sendSuccess(res, { file: attachment }, 201);
  } catch (err) {
    next(err);
  }
});

filesRouter.get("/:id/download", async (req, res, next) => {
  try {
    const attachment = await getPrisma().attachment.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!attachment) throw new AppError(404, "FILE_NOT_FOUND", "File not found.");

    const buf = await readStoredFile(attachment.storageKey);
    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${attachment.filename.replace(/"/g, "")}"`
    );
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

filesRouter.delete("/:id", async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const attachment = await prisma.attachment.findFirst({
      where: { id: String(req.params.id), userId: req.authUser!.id }
    });
    if (!attachment) throw new AppError(404, "FILE_NOT_FOUND", "File not found.");

    await deleteStoredFile(attachment.storageKey);
    await prisma.attachment.delete({ where: { id: attachment.id } });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
