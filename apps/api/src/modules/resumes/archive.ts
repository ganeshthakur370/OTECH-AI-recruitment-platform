import JSZip from "jszip";
import path from "path";
import { config } from "../../config";
import { ApiError } from "../../lib/errors";

export interface ResumeFileBuffer {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}

const supportedExtensions = new Set([".pdf", ".docx"]);

export function hasPdfSignature(buffer: Buffer): boolean {
  return (
    buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-"
  );
}

export async function isValidDocx(buffer: Buffer): Promise<boolean> {
  if (buffer.length < 4 || buffer.subarray(0, 2).toString("hex") !== "504b")
    return false;
  try {
    const zip = await JSZip.loadAsync(buffer);
    const entries = Object.values(zip.files).filter((entry) => !entry.dir);
    let total = 0;
    for (const entry of entries) {
      safeArchivePath(
        (entry as unknown as { unsafeOriginalName?: string })
          .unsafeOriginalName ?? entry.name,
      );
      const permissions = entry.unixPermissions;
      const mode =
        typeof permissions === "number"
          ? permissions
          : typeof permissions === "string"
            ? Number.parseInt(permissions, 8)
            : 0;
      if ((mode & 0o170000) === 0o120000) return false;
      const sizes = (
        entry as unknown as {
          _data?: { uncompressedSize?: number; compressedSize?: number };
        }
      )._data;
      const uncompressedSize = sizes?.uncompressedSize ?? 0;
      const compressedSize = sizes?.compressedSize ?? 0;
      total += uncompressedSize;
      if (
        uncompressedSize > config.uploads.maxFileSizeMB * 1024 * 1024 ||
        total > config.uploads.maxTotalUncompressedMB * 1024 * 1024
      )
        return false;
      if (
        compressedSize === 0
          ? uncompressedSize > 0
          : uncompressedSize / compressedSize >
            config.uploads.maxCompressionRatio
      )
        return false;
    }
    return Boolean(
      zip.file("[Content_Types].xml") && zip.file("word/document.xml"),
    );
  } catch {
    return false;
  }
}

export async function validateResumeFile(
  file: ResumeFileBuffer,
): Promise<void> {
  if (file.buffer.byteLength > config.uploads.maxFileSizeMB * 1024 * 1024) {
    throw ApiError.badRequest(
      `Resume file exceeds the ${config.uploads.maxFileSizeMB} MB per-resume limit: ${file.originalName}`,
    );
  }
  const extension = path.extname(file.originalName).toLowerCase();
  if (!supportedExtensions.has(extension))
    throw ApiError.badRequest(
      `Unsupported resume format: ${file.originalName}`,
    );
  if (extension === ".pdf") {
    if (!hasPdfSignature(file.buffer))
      throw ApiError.badRequest(
        `File signature does not match PDF: ${file.originalName}`,
      );
    file.mimeType = "application/pdf";
  }
  if (extension === ".docx") {
    if (!(await isValidDocx(file.buffer)))
      throw ApiError.badRequest(
        `File is not a valid DOCX document: ${file.originalName}`,
      );
    file.mimeType =
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
}

export function safeArchivePath(entryName: string): string {
  const normalized = entryName.replace(/\\/g, "/");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalized)
  ) {
    throw ApiError.badRequest("ZIP archive contains an absolute path");
  }
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === ".." || segment === ".")) {
    throw ApiError.badRequest("ZIP archive contains an unsafe path");
  }
  const resolved = path.posix.normalize(normalized);
  if (resolved === ".." || resolved.startsWith("../"))
    throw ApiError.badRequest("ZIP archive contains an unsafe path");
  return resolved;
}

export async function extractResumeArchive(
  buffer: Buffer,
  archiveName: string,
): Promise<ResumeFileBuffer[]> {
  if (buffer.subarray(0, 2).toString("hex") !== "504b") {
    throw ApiError.badRequest(`${archiveName} is not a valid ZIP archive`);
  }

  let archive: JSZip;
  try {
    archive = await JSZip.loadAsync(buffer);
  } catch {
    throw ApiError.badRequest(`Could not read ZIP archive: ${archiveName}`);
  }

  const files = Object.values(archive.files).filter((entry) => !entry.dir);
  if (!files.length) throw ApiError.badRequest("ZIP archive contains no files");
  if (files.length > config.uploads.maxBatchFiles)
    throw ApiError.badRequest(
      `ZIP archive exceeds ${config.uploads.maxBatchFiles} files`,
    );

  let uncompressedTotal = 0;
  const extracted: ResumeFileBuffer[] = [];
  for (const entry of files) {
    const safePath = safeArchivePath(
      (entry as unknown as { unsafeOriginalName?: string })
        .unsafeOriginalName ?? entry.name,
    );
    if (safePath.startsWith("__MACOSX/")) continue;
    const permissions = entry.unixPermissions;
    const numericPermissions =
      typeof permissions === "number"
        ? permissions
        : typeof permissions === "string"
          ? Number.parseInt(permissions, 8)
          : 0;
    if ((numericPermissions & 0o170000) === 0o120000)
      throw ApiError.badRequest("ZIP archive contains a symbolic link");

    const extension = path.posix.extname(safePath).toLowerCase();
    if (!supportedExtensions.has(extension)) continue;
    const metadata = (
      entry as unknown as {
        _data?: { uncompressedSize?: number; compressedSize?: number };
      }
    )._data;
    const uncompressedSize = metadata?.uncompressedSize ?? 0;
    const compressedSize = metadata?.compressedSize ?? 0;
    if (uncompressedSize > config.uploads.maxFileSizeMB * 1024 * 1024)
      throw ApiError.badRequest(
        `ZIP entry exceeds the per-file size limit: ${safePath}`,
      );
    uncompressedTotal += uncompressedSize;
    if (
      uncompressedTotal >
      config.uploads.maxTotalUncompressedMB * 1024 * 1024
    ) {
      throw ApiError.badRequest(
        "ZIP archive exceeds the total uncompressed size limit",
      );
    }
    if (
      compressedSize === 0
        ? uncompressedSize > 0
        : uncompressedSize / compressedSize > config.uploads.maxCompressionRatio
    ) {
      throw ApiError.badRequest(
        "ZIP archive compression ratio exceeds the allowed limit",
      );
    }
    const name = path.posix.basename(safePath);
    const extractedBuffer = await entry.async("nodebuffer");
    await validateResumeFile({
      originalName: name,
      mimeType:
        extension === ".pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: extractedBuffer,
    });
    extracted.push({
      originalName: name,
      mimeType:
        extension === ".pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: extractedBuffer,
    });
  }

  if (!extracted.length)
    throw ApiError.badRequest(
      "ZIP archive does not contain supported PDF or DOCX resumes",
    );
  return extracted;
}
