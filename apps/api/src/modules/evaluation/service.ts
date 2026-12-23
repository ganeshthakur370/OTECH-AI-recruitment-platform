import { prisma } from "../../lib/prisma";
import { ApiError } from "../../lib/errors";
import { createEvaluationSchema, evaluationFilterSchema } from "./schema";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { buildPagination } from "../../lib/paginate";

const EVALUATION_SELECT = {
  id: true,
  score: true,
  requiredSkillsScore: true,
  experienceScore: true,
  projectScore: true,
  preferredSkillsScore: true,
  educationScore: true,
  matchedRequirements: true,
  createdAt: true,
  updatedAt: true,
  candidate: { select: { id: true, fullName: true } },
  job: { select: { id: true, title: true } },
  evidence: true,
};

export async function listEvaluations(
  recruiterId: string,
  input: z.infer<typeof evaluationFilterSchema>,
) {
  const { skip, take } = buildPagination(input.page, input.pageSize);
  const where: Prisma.EvaluationWhereInput = { recruiterId };
  if (input.jobId) where.jobId = input.jobId;
  if (input.candidateId) where.candidateId = input.candidateId;
  if (input.minScore !== undefined) where.score = { gte: input.minScore };

  const [evaluations, total] = await Promise.all([
    prisma.evaluation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: EVALUATION_SELECT,
    }),
    prisma.evaluation.count({ where }),
  ]);
  return { evaluations, total };
}

export async function createEvaluation(
  recruiterId: string,
  input: z.infer<typeof createEvaluationSchema>,
) {
  const job = prisma.job.findFirst({ where: { id: input.jobId, recruiterId } });
  const candidate = prisma.candidate.findFirst({
    where: { id: input.candidateId, recruiterId },
  });
  const [jobExists, candidateExists] = await Promise.all([job, candidate]);
  if (!jobExists) throw ApiError.notFound("Job not found");
  if (!candidateExists) throw ApiError.notFound("Candidate not found");

  if (input.resumeId) {
    const resume = await prisma.resume.findFirst({
      where: {
        id: input.resumeId,
        recruiterId,
        candidateId: input.candidateId,
      },
      select: { id: true },
    });
    if (!resume) throw ApiError.notFound("Resume not found for this candidate");
  }
  return prisma.evaluation.create({
    data: {
      ...input,
      recruiterId,
      matchedRequirements: input.matchedRequirements || [],
      undocumentedRequirements: input.undocumentedRequirements || [],
      verifyInInterview: input.verifyInInterview || [],
      evidence: {
        create: (input.evidence || []).map((e) => ({
          category: e.category,
          claim: e.claim,
          excerpt: e.excerpt,
          verified: e.verified,
        })),
      },
    },
    select: EVALUATION_SELECT,
  });
}

export async function getEvaluation(recruiterId: string, evaluationId: string) {
  const evaluation = await prisma.evaluation.findFirst({
    where: { id: evaluationId, recruiterId },
    select: EVALUATION_SELECT,
  });
  if (!evaluation) throw ApiError.notFound("Evaluation not found");
  return evaluation;
}
