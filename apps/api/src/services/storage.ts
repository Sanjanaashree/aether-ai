import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { capabilities, env } from "../config/env.js";
import { AppError } from "../middleware/security.js";

const ALLOWED_MIME_PREFIXES = [
  "text/",
  "application/json",
  "application/javascript",
  "application/typescript",
  "application/pdf",
  "application/xml",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif"
];

export function validateUploadedFile(file: {
  originalname: string;
  mimetype: string;
  size: number;
}) {
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new AppError(
      400,
      "FILE_TOO_LARGE",
      `File exceeds maximum size of ${env.MAX_UPLOAD_MB} MB.`
    );
  }
  const allowed = ALLOWED_MIME_PREFIXES.some((prefix) =>
    file.mimetype.toLowerCase().startsWith(prefix)
  );
  if (!allowed) {
    throw new AppError(
      400,
      "UNSUPPORTED_FILE_TYPE",
      `File type '${file.mimetype}' is not permitted.`
    );
  }
}

export function sanitizeFilename(filename: string): string {
  return path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function saveUploadedBuffer(params: {
  userId: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ storageKey: string; extractedText: string | null }> {
  const safeName = sanitizeFilename(params.filename);
  const storageKey = `${params.userId}/${randomUUID()}-${safeName}`;

  if (capabilities.hasS3()) {
    // S3-compatible integration boundary: requires AWS/S3 client SDK or signed PUT if enabled.
    throw new AppError(
      503,
      "S3_NOT_IMPLEMENTED",
      "S3 storage driver configured without S3 client credentials binding. Use STORAGE_DRIVER=local for local development or attach @aws-sdk/client-s3 in production."
    );
  }

  const rootDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
  const targetPath = path.resolve(rootDir, storageKey);
  if (!targetPath.startsWith(rootDir)) {
    throw new AppError(400, "INVALID_PATH", "Invalid storage path.");
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, params.buffer);

  let extractedText: string | null = null;
  if (
    params.mimeType.startsWith("text/") ||
    params.mimeType === "application/json" ||
    params.mimeType.includes("javascript") ||
    params.mimeType.includes("typescript") ||
    params.mimeType === "application/xml"
  ) {
    extractedText = params.buffer.toString("utf8").slice(0, 50_000);
  }

  return { storageKey, extractedText };
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  const rootDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
  const targetPath = path.resolve(rootDir, storageKey);
  if (!targetPath.startsWith(rootDir)) {
    throw new AppError(400, "INVALID_PATH", "Invalid storage key.");
  }
  return fs.readFile(targetPath);
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  const rootDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
  const targetPath = path.resolve(rootDir, storageKey);
  if (!targetPath.startsWith(rootDir)) return;
  await fs.rm(targetPath, { force: true });
}
