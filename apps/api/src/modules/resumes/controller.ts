import { Request, Response } from "express";
import { readFile, unlink } from "fs/promises";
import * as resumeService from "./service";
import { asyncHandler } from "../../lib/errors";
import { ApiError } from "../../lib/errors";
import { resumeListSchema } from "./service";
import type { ResumeFileBuffer } from "./archive";

export const listResumes = asyncHandler(async (req: Request, res: Response) => {
  const input = resumeListSchema.parse(req.query);
  const result = await resumeService.listResumes(req.user!.id, input);
  res.json(result);
});

export const getResume = asyncHandler(async (req: Request, res: Response) => {
  const result = await resumeService.getResume(req.user!.id, req.params.id);
  res.json(result);
});

export const listBatches = asyncHandler(async (req: Request, res: Response) => {
  res.json({ batches: await resumeService.listBatches(req.user!.id) });
});

export const getBatch = asyncHandler(async (req: Request, res: Response) => {
  res.json(await resumeService.getBatch(req.user!.id, req.params.id));
});

export const retryBatch = asyncHandler(async (req: Request, res: Response) => {
  res.json(await resumeService.retryFailedFiles(req.user!.id, req.params.id));
});

export const uploadBatch = asyncHandler(async (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length)
    throw ApiError.badRequest("Choose one or more PDF, DOCX or ZIP files");
  const uploads: ResumeFileBuffer[] = [];
  try {
    for (const file of files) {
      uploads.push({
        originalName: file.originalname,
        mimeType: file.mimetype,
        buffer: await readFile(file.path),
      });
    }
    const batch = await resumeService.createBatch(
      req.user!.id,
      req.body.jobId,
      uploads,
    );
    res.status(202).json(batch);
  } finally {
    await Promise.all(
      files.map((file) => unlink(file.path).catch(() => undefined)),
    );
  }
});

export const downloadResume = asyncHandler(
  async (req: Request, res: Response) => {
    const file = await resumeService.readResumeFile(
      req.user!.id,
      req.params.id,
    );
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    res.setHeader("Content-Length", file.buffer.byteLength);
    res.send(file.buffer);
  },
);

export const deleteResume = asyncHandler(
  async (req: Request, res: Response) => {
    res.json(await resumeService.deleteResume(req.user!.id, req.params.id));
  },
);
