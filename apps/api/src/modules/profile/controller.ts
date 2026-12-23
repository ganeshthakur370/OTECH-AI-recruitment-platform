import { Request, Response } from "express";
import { randomUUID } from "crypto";
import path from "path";
import { mkdir, readFile, writeFile } from "fs/promises";
import * as profileService from "./service";
import { asyncHandler, ApiError } from "../../lib/errors";
import { config } from "../../config";
import { prisma } from "../../lib/prisma";

export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  res.json(await profileService.getProfile(req.user!.id));
});

export const updateProfile = asyncHandler(
  async (req: Request, res: Response) => {
    res.json(await profileService.updateProfile(req.user!.id, req.body));
  },
);

export const updatePrefs = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    await profileService.updateNotificationPrefs(req.user!.id, req.body),
  );
});

export const updateAvatar = asyncHandler(
  async (req: Request, res: Response) => {
    const kind = req.params.kind;
    if (kind !== "avatar" && kind !== "cover")
      throw ApiError.badRequest("Image type must be avatar or cover");
    const file = req.file;
    if (!file) throw ApiError.badRequest("Choose a PNG, JPEG or WebP image");
    const signatures: Array<{
      mime: string;
      extension: string;
      valid: (buffer: Buffer) => boolean;
    }> = [
      {
        mime: "image/jpeg",
        extension: ".jpg",
        valid: (buffer) =>
          buffer.length >= 3 &&
          buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
      },
      {
        mime: "image/png",
        extension: ".png",
        valid: (buffer) =>
          buffer.length >= 8 &&
          buffer
            .subarray(0, 8)
            .equals(
              Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            ),
      },
      {
        mime: "image/webp",
        extension: ".webp",
        valid: (buffer) =>
          buffer.length >= 12 &&
          buffer.toString("ascii", 0, 4) === "RIFF" &&
          buffer.toString("ascii", 8, 12) === "WEBP",
      },
    ];
    const signature = signatures.find((item) => item.valid(file.buffer));
    if (!signature)
      throw ApiError.badRequest("The uploaded file is not a supported image");
    const directory = path.resolve(config.uploads.dir, "profile");
    await mkdir(directory, { recursive: true });
    const fileName = `${randomUUID()}${signature.extension}`;
    await writeFile(path.join(directory, fileName), file.buffer, {
      flag: "wx",
      mode: 0o600,
    });
    const profile = await profileService.updateProfileImage(
      req.user!.id,
      kind,
      `/api/v1/profile/media/${kind}/${fileName}`,
    );
    res.status(201).json(profile);
  },
);

export const updateScoringWeights = asyncHandler(
  async (req: Request, res: Response) => {
    res.json(await profileService.updateScoringWeights(req.user!.id, req.body));
  },
);

export const updateJobScoringWeights = asyncHandler(
  async (req: Request, res: Response) => {
    res.json(
      await profileService.updateScoringWeights(
        req.user!.id,
        req.body,
        req.params.jobId,
      ),
    );
  },
);

export const exportWorkspace = asyncHandler(
  async (req: Request, res: Response) => {
    const exported = await profileService.exportWorkspace(req.user!.id);
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="otech-workspace-export.json"',
    );
    res.json(exported);
  },
);

export const getProfileMedia = asyncHandler(
  async (req: Request, res: Response) => {
    const kind = req.params.kind;
    const fileName = req.params.filename;
    if (
      (kind !== "avatar" && kind !== "cover") ||
      !/^[0-9a-f-]{36}\.(?:jpg|png|webp)$/i.test(fileName)
    ) {
      throw ApiError.notFound("Profile image not found");
    }
    const expectedUrl = `/api/v1/profile/media/${kind}/${fileName}`;
    const profile =
      kind === "avatar"
        ? await prisma.recruiter.findFirst({
            where: { id: req.user!.id, avatarUrl: expectedUrl },
            select: { id: true },
          })
        : await prisma.recruiter.findFirst({
            where: { id: req.user!.id, coverUrl: expectedUrl },
            select: { id: true },
          });
    if (!profile) throw ApiError.notFound("Profile image not found");
    const filePath = path.resolve(config.uploads.dir, "profile", fileName);
    const buffer = await readFile(filePath).catch(() => {
      throw ApiError.notFound("Profile image not found");
    });
    const extension = path.extname(fileName).toLowerCase();
    const contentType =
      extension === ".jpg"
        ? "image/jpeg"
        : extension === ".png"
          ? "image/png"
          : "image/webp";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(buffer);
  },
);
