import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
};

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|pdf)$/;

/** Resolves the disk directory where report attachments are stored. */
export function getReportUploadDir(): string {
  return process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(process.cwd(), "uploads", "reportes");
}

/** Validates an uploaded file (type + size) and persists it with a safe UUID filename. */
export async function saveUploadedReportFile(file: File): Promise<
  | { ok: true; url: string; filename: string; mime: string; size: number }
  | { ok: false; error: string; status: number }
> {
  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return {
      ok: false,
      error: "Formato no permitido. Solo se aceptan imágenes (PNG, JPG, WEBP, GIF) o PDF.",
      status: 400,
    };
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: "El archivo supera el límite permitido de 5 MB.",
      status: 400,
    };
  }

  const uploadDir = getReportUploadDir();
  await mkdir(uploadDir, { recursive: true });

  const filename = `${randomUUID()}.${ext}`;
  const targetPath = path.join(uploadDir, filename);
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(targetPath, buffer);

  return {
    ok: true,
    url: `/api/uploads/reportes/${filename}`,
    filename,
    mime: file.type,
    size: file.size,
  };
}

/** Reads a previously uploaded report attachment safely, blocking path traversal. */
export async function readUploadedReportFile(
  filename: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!SAFE_FILENAME_REGEX.test(filename)) {
    return null;
  }

  const uploadDir = getReportUploadDir();
  const targetPath = path.join(uploadDir, filename);
  const ext = path.extname(filename).slice(1).toLowerCase();
  const mime = EXT_TO_MIME[ext];
  if (!mime) return null;

  try {
    const buffer = await readFile(targetPath);
    return { buffer, mime };
  } catch {
    return null;
  }
}
