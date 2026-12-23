import { z } from "zod";

export const uploadBatchSchema = z.object({
  jobId: z.string().cuid(),
});

export const resumeFilterSchema = z.object({
  batchId: z.string().cuid().optional(),
  status: z
    .enum(["QUEUED", "EXTRACTING", "PARSING", "SCORED", "FAILED"])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const scoreSchema = z.object({
  requiredSkillsWeight: z.number().int().min(0).max(100).optional(),
  experienceWeight: z.number().int().min(0).max(100).optional(),
  projectWeight: z.number().int().min(0).max(100).optional(),
  preferredSkillsWeight: z.number().int().min(0).max(100).optional(),
  educationWeight: z.number().int().min(0).max(100).optional(),
});

export type UploadBatchInput = z.infer<typeof uploadBatchSchema>;
export type ScoreParams = z.infer<typeof scoreSchema>;
