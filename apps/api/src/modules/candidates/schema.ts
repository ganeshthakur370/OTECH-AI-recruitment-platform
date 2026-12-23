import { z } from "zod";

export const candidateStageSchema = z.enum([
  "APPLIED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
  "FINAL_REVIEW",
  "SELECTED",
  "REJECTED",
]);

export const updateStageSchema = z
  .object({
    stage: candidateStageSchema,
    expectedStage: candidateStageSchema.optional(),
    note: z.string().max(500).optional(),
  })
  .strict();
export const bulkUpdateStageSchema = z
  .object({
    updates: z
      .array(
        z
          .object({
            candidateId: z.string().cuid(),
            stage: candidateStageSchema,
            expectedStage: candidateStageSchema.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict()
  .superRefine((input, context) => {
    const ids = input.updates.map((item) => item.candidateId);
    if (new Set(ids).size !== ids.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Candidate IDs must be unique",
        path: ["updates"],
      });
  });
export const createCandidateSchema = z.object({
  jobId: z.string().cuid().optional().nullable(),
  fullName: z.string().trim().min(1).max(200),
  email: z.string().email().max(200).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  location: z.string().max(100).optional().nullable(),
  headline: z.string().max(200).optional().nullable(),
});
export const candidateFilterSchema = z.object({
  stage: z
    .union([candidateStageSchema, z.array(candidateStageSchema)])
    .optional(),
  search: z.string().trim().max(200).optional(),
  skill: z.string().trim().max(100).optional(),
  jobId: z.string().cuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const candidateNoteSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});
export const compareCandidatesSchema = z.object({
  candidates: z
    .string()
    .min(1)
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().cuid()).min(2).max(3)),
});
export type CandidateStage = z.infer<typeof candidateStageSchema>;
export type UpdateStageInput = z.infer<typeof updateStageSchema>;
