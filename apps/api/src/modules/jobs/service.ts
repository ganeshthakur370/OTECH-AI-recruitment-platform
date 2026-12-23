import { prisma } from "../../lib/prisma";
import { unlink } from "fs/promises";
import path from "path";
import { config } from "../../config";
import { ApiError } from "../../lib/errors";
import {
  createJobSchema,
  requirementsSchema,
  updateJobSchema,
  jobListSchema,
} from "./schema";
import { z } from "zod";
import { buildPagination } from "../../lib/paginate";

const JOB_SELECT = {
  id: true,
  title: true,
  description: true,
  department: true,
  location: true,
  employmentType: true,
  experienceMin: true,
  experienceMax: true,
  salaryMin: true,
  salaryMax: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  candidates: {
    select: {
      id: true,
      fullName: true,
      email: true,
      stage: true,
      score: true,
      createdAt: true,
    },
  },
  requirements: true,
  evaluations: {
    select: { id: true, score: true, candidateId: true, createdAt: true },
  },
  postings: {
    select: { id: true, platform: true, title: true, createdAt: true },
  },
  scoreProfiles: true,
} as const;

export async function listJobs(
  recruiterId: string,
  query: z.infer<typeof jobListSchema>,
) {
  const { skip, take } = buildPagination(query.page, query.pageSize);
  const where = {
    recruiterId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: "insensitive" as const } },
            {
              description: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };
  const [jobs, total] = await Promise.all([
    prisma.job.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: JOB_SELECT,
    }),
    prisma.job.count({ where }),
  ]);
  return { jobs, total, page: query.page, pageSize: query.pageSize };
}

export async function getJob(recruiterId: string, jobId: string) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: JOB_SELECT,
  });
  if (!job) throw ApiError.notFound("Job not found");
  return job;
}

export async function createJob(
  recruiterId: string,
  input: z.infer<typeof createJobSchema>,
) {
  const { status, requirements, ...jobFields } = input;
  const job = await prisma.job.create({
    data: {
      recruiterId,
      ...jobFields,
      status,
      requirements: { create: requirements ?? {} },
    },
    select: JOB_SELECT,
  });
  await prisma.activityLog.create({
    data: {
      recruiterId,
      jobId: job.id,
      action: "job_created",
      entity: "job",
      entityId: job.id,
    },
  });
  return job;
}

export async function updateJob(
  recruiterId: string,
  jobId: string,
  input: z.infer<typeof updateJobSchema>,
) {
  const existing = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: { id: true },
  });
  if (!existing) throw ApiError.notFound("Job not found");
  const job = await prisma.job.update({
    where: { id: jobId },
    data: input,
    select: JOB_SELECT,
  });
  await prisma.activityLog.create({
    data: {
      recruiterId,
      jobId,
      action: "job_updated",
      entity: "job",
      entityId: jobId,
    },
  });
  return job;
}

export async function deleteJob(recruiterId: string, jobId: string) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: { id: true, title: true },
  });
  if (!job) throw ApiError.notFound("Job not found");

  const storedNames = await prisma.$transaction(async (transaction) => {
    const [batches, linkedCandidates] = await Promise.all([
      transaction.resumeBatch.findMany({
        where: { recruiterId, jobId },
        select: { id: true },
      }),
      transaction.candidate.findMany({
        where: {
          recruiterId,
          OR: [{ jobId }, { evaluations: { some: { jobId } } }],
        },
        select: {
          id: true,
          isSaved: true,
          evaluations: {
            where: { jobId: { not: jobId } },
            select: { id: true },
            take: 1,
          },
        },
      }),
    ]);
    const batchIds = batches.map((batch) => batch.id);
    const removableCandidateIds = linkedCandidates
      .filter(
        (candidate) => !candidate.isSaved && candidate.evaluations.length === 0,
      )
      .map((candidate) => candidate.id);
    const candidateResumeRows = removableCandidateIds.length
      ? await transaction.resume.findMany({
          where: { recruiterId, candidateId: { in: removableCandidateIds } },
          select: { id: true },
        })
      : [];
    const batchResumeRows = batchIds.length
      ? await transaction.batchFile.findMany({
          where: { batchId: { in: batchIds }, resumeId: { not: null } },
          select: { resumeId: true },
        })
      : [];
    const relatedResumeIds = [
      ...new Set([
        ...candidateResumeRows.map((resume) => resume.id),
        ...batchResumeRows
          .map((file) => file.resumeId)
          .filter((id): id is string => Boolean(id)),
      ]),
    ];

    if (removableCandidateIds.length) {
      await transaction.candidate.deleteMany({
        where: { recruiterId, id: { in: removableCandidateIds } },
      });
    }
    if (batchIds.length) {
      await transaction.resumeBatch.deleteMany({
        where: { recruiterId, id: { in: batchIds } },
      });
    }
    await transaction.job.delete({ where: { id: jobId } });

    if (!relatedResumeIds.length) return [] as string[];
    const possibleOrphans = await transaction.resume.findMany({
      where: { recruiterId, id: { in: relatedResumeIds } },
      select: {
        id: true,
        storedName: true,
        candidateId: true,
        batchFiles: { select: { id: true }, take: 1 },
        evaluations: { select: { id: true }, take: 1 },
      },
    });
    const orphaned = possibleOrphans.filter(
      (resume) =>
        !resume.candidateId &&
        resume.batchFiles.length === 0 &&
        resume.evaluations.length === 0,
    );
    if (orphaned.length)
      await transaction.resume.deleteMany({
        where: { recruiterId, id: { in: orphaned.map((resume) => resume.id) } },
      });
    return orphaned.map((resume) => resume.storedName);
  });

  await Promise.all(
    storedNames.map((storedName) =>
      unlink(path.join(path.resolve(config.uploads.dir), storedName)).catch(
        () => undefined,
      ),
    ),
  );
  await prisma.activityLog.create({
    data: {
      recruiterId,
      action: "job_deleted",
      entity: "job",
      entityId: jobId,
      metadata: { title: job.title, preservedSavedCandidates: true },
    },
  });
  return { ok: true };
}

export async function updateRequirements(
  recruiterId: string,
  jobId: string,
  input: z.infer<typeof requirementsSchema>,
) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: { id: true },
  });
  if (!job) throw ApiError.notFound("Job not found");
  return prisma.jobRequirements.upsert({
    where: { jobId },
    update: input,
    create: { jobId, ...input },
  });
}

export async function getStats(recruiterId: string) {
  const [
    activeJobs,
    totalJobs,
    totalCandidates,
    resumesProcessed,
    shortlisted,
    pendingReviews,
    scheduledInterviews,
  ] = await Promise.all([
    prisma.job.count({ where: { recruiterId, status: "ACTIVE" } }),
    prisma.job.count({ where: { recruiterId } }),
    prisma.candidate.count({ where: { recruiterId } }),
    prisma.resume.count({ where: { recruiterId, status: "SCORED" } }),
    prisma.candidate.count({ where: { recruiterId, stage: "SHORTLISTED" } }),
    prisma.candidate.count({
      where: { recruiterId, stage: { in: ["APPLIED", "UNDER_REVIEW"] } },
    }),
    prisma.interview.count({ where: { recruiterId, status: "SCHEDULED" } }),
  ]);
  return {
    activeJobs,
    totalJobs,
    totalCandidates,
    resumesProcessed,
    shortlisted,
    pendingReviews,
    scheduledInterviews,
  };
}
