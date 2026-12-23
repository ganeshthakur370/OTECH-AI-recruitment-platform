import { z } from "zod";

export const createEvaluationSchema = z.object({
  candidateId: z.string().cuid(),
  jobId: z.string().cuid(),
  resumeId: z.string().cuid().optional().nullable(),
  score: z.number().int().min(0).max(100),
  requiredSkillsScore: z.number().min(0).max(100).optional(),
  experienceScore: z.number().min(0).max(100).optional(),
  projectScore: z.number().min(0).max(100).optional(),
  preferredSkillsScore: z.number().min(0).max(100).optional(),
  educationScore: z.number().min(0).max(100).optional(),
  matchedRequirements: z.array(z.string().max(200)).max(200).optional(),
  undocumentedRequirements: z.array(z.string().max(200)).max(200).optional(),
  verifyInInterview: z.array(z.string().max(500)).max(200).optional(),
  evidence: z
    .array(
      z.object({
        category: z.string().max(100),
        claim: z.string().max(1000),
        excerpt: z.string().max(2000).nullable().optional(),
        verified: z.boolean().nullable().optional(),
      }),
    )
    .max(200)
    .optional(),
});

export const evaluationFilterSchema = z.object({
  jobId: z.string().cuid().optional(),
  candidateId: z.string().cuid().optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type CreateEvaluationInput = z.infer<typeof createEvaluationSchema>;
