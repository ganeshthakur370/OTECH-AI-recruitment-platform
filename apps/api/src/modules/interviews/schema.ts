import { z } from "zod";

export const createInterviewSchema = z.object({
  candidateId: z.string().cuid(),
  jobId: z.string().cuid(),
  type: z
    .enum(["TECHNICAL", "HR", "MANAGERIAL", "PANEL", "SCREENING"])
    .default("TECHNICAL"),
  scheduledAt: z.coerce.date(),
  durationMin: z.number().min(15).max(240).default(60),
  interviewer: z.string().max(100).optional(),
  location: z.string().max(200).optional(),
});

export const updateInterviewSchema = z
  .object({
    status: z
      .enum(["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"])
      .optional(),
    scheduledAt: z.coerce.date().optional(),
    durationMin: z.number().int().min(15).max(240).optional(),
    interviewer: z.string().max(100).optional(),
    location: z.string().max(200).optional(),
    notes: z.string().max(5000).optional(),
    scorecard: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one interview field to update",
  );

export const generateQuestionsSchema = z.object({
  jobId: z.string().cuid(),
  candidateId: z.string().cuid().optional(),
  type: z
    .enum([
      "TECHNICAL",
      "PROJECT",
      "PROBLEM_SOLVING",
      "EXPERIENCE",
      "ROLE_SPECIFIC",
    ])
    .optional(),
  count: z.number().int().min(1).max(10).default(5),
});

export type CreateInterviewInput = z.infer<typeof createInterviewSchema>;
