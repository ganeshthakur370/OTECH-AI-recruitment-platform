import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  extractResumeArchive,
  hasPdfSignature,
  safeArchivePath,
  validateResumeFile,
} from "./archive";

describe("resume archive safety", () => {
  it("accepts safe relative archive names", () => {
    expect(safeArchivePath("applications/engineer.pdf")).toBe(
      "applications/engineer.pdf",
    );
  });
  it.each([
    "../secret.pdf",
    "folder/../../secret.pdf",
    "/etc/passwd",
    "C:\\temp\\resume.pdf",
    "folder/./resume.pdf",
  ])("rejects unsafe archive path %s", (name) => {
    expect(() => safeArchivePath(name)).toThrow();
  });
  it("recognizes PDF magic bytes rather than trusting the extension", () => {
    expect(hasPdfSignature(Buffer.from("%PDF-1.7"))).toBe(true);
    expect(hasPdfSignature(Buffer.from("not-a-pdf"))).toBe(false);
  });
});

describe("uploaded ZIP safety", () => {
  it("rejects path traversal entries before extracting files", async () => {
    const zip = new JSZip();
    zip.file("../outside.pdf", Buffer.from("%PDF-1.7"));
    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    await expect(extractResumeArchive(buffer, "unsafe.zip")).rejects.toThrow();
  });

  it("rejects symbolic links in ZIP archives", async () => {
    const zip = new JSZip();
    zip.file("shortcut.pdf", Buffer.from("%PDF-1.7"), {
      unixPermissions: "120777",
    });
    const buffer = await zip.generateAsync({
      type: "nodebuffer",
      platform: "UNIX",
    });
    await expect(extractResumeArchive(buffer, "symlink.zip")).rejects.toThrow(
      /symbolic link/i,
    );
  });

  it("rejects highly compressed archive entries before decompression", async () => {
    const zip = new JSZip();
    zip.file("large.pdf", Buffer.from(`%PDF-1.7${"A".repeat(1024 * 1024)}`));
    const buffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    });
    await expect(extractResumeArchive(buffer, "bomb.zip")).rejects.toThrow(
      /compression ratio/i,
    );
  });

  it("rejects misleading file extensions with invalid magic bytes", async () => {
    await expect(
      validateResumeFile({
        originalName: "resume.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("not really a PDF"),
      }),
    ).rejects.toThrow(/signature/i);
  });
});
