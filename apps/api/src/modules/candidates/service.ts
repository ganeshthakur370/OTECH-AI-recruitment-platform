import { prisma } from "../../lib/prisma";
import { ApiError } from "../../lib/errors";
import {
  updateStageSchema,
  createCandidateSchema,
  candidateFilterSchema,
} from "./schema";
import { z } from "zod";
import { buildPagination } from "../../lib/paginate";
import { createNotification } from "../notifications/service";

const CANDIDATE_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  location: true,
  headline: true,
  summary: true,
  currentCompany: true,
  currentTitle: true,
  totalExperienceYears: true,
  stage: true,
  isSaved: true,
  score: true,
  createdAt: true,
  updatedAt: true,
  skills: { select: { id: true, name: true, level: true, years: true } },
  evaluations: {
    select: {
      id: true,
      score: true,
      jobId: true,
      resumeId: true,
      requiredSkillsScore: true,
      experienceScore: true,
      projectScore: true,
      preferredSkillsScore: true,
      educationScore: true,
      matchedRequirements: true,
      undocumentedRequirements: true,
      verifyInInterview: true,
      createdAt: true,
      evidence: true,
      job: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" as const },
  },
  resumes: {
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileSize: true,
      status: true,
      score: true,
      createdAt: true,
    },
  },
  stages: { orderBy: { createdAt: "desc" as const }, take: 20 },
  notes: { orderBy: { updatedAt: "desc" as const }, take: 20 },
} as const;

export async function listCandidates(
  recruiterId: string,
  input: z.infer<typeof candidateFilterSchema>,
) {
  const { skip, take } = buildPagination(input.page, input.pageSize);
  const stages = input.stage
    ? Array.isArray(input.stage)
      ? input.stage
      : [input.stage]
    : undefined;
  const where = {
    recruiterId,
    ...(stages ? { stage: { in: stages } } : {}),
    ...(input.jobId
      ? {
          OR: [
            { jobId: input.jobId },
            { evaluations: { some: { jobId: input.jobId } } },
          ],
        }
      : {}),
    ...(input.search
      ? {
          AND: [
            {
              OR: [
                {
                  fullName: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  email: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  currentCompany: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            },
          ],
        }
      : {}),
    ...(input.skill
      ? {
          skills: {
            some: {
              name: { contains: input.skill, mode: "insensitive" as const },
            },
          },
        }
      : {}),
  };
  const total = await prisma.candidate.count({ where });
  if (input.jobId) {
    const allForJob = await prisma.candidate.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: CANDIDATE_SELECT,
    });
    const ranked = allForJob
      .map((candidate) => ({
        ...candidate,
        score:
          candidate.evaluations.find(
            (evaluation) => evaluation.jobId === input.jobId,
          )?.score ?? null,
      }))
      .sort(
        (a, b) =>
          (b.score ?? -1) - (a.score ?? -1) ||
          b.createdAt.getTime() - a.createdAt.getTime(),
      );
    return {
      candidates: ranked.slice(skip, skip + take),
      total,
      page: input.page,
      pageSize: input.pageSize,
    };
  }
  const candidates = await prisma.candidate.findMany({
    where,
    orderBy: [{ score: "desc" }, { createdAt: "desc" }],
    skip,
    take,
    select: CANDIDATE_SELECT,
  });
  return { candidates, total, page: input.page, pageSize: input.pageSize };
}

export async function createCandidate(
  recruiterId: string,
  input: z.infer<typeof createCandidateSchema>,
) {
  if (input.jobId) {
    const job = await prisma.job.findFirst({
      where: { id: input.jobId, recruiterId },
      select: { id: true },
    });
    if (!job) throw ApiError.notFound("Job not found");
  }
  if (input.email) {
    const existing = await prisma.candidate.findFirst({
      where: { recruiterId, email: input.email.toLowerCase() },
      select: { id: true },
    });
    if (existing)
      throw ApiError.conflict(
        "A candidate with this email already exists in your workspace",
      );
  }
  const candidate = await prisma.candidate.create({
    data: { ...input, recruiterId, email: input.email?.toLowerCase() },
    select: CANDIDATE_SELECT,
  });
  await prisma.activityLog.create({
    data: {
      recruiterId,
      candidateId: candidate.id,
      action: "candidate_created",
      entity: "candidate",
      entityId: candidate.id,
    },
  });
  return candidate;
}

export async function getCandidate(recruiterId: string, candidateId: string) {
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, recruiterId },
    select: {
      ...CANDIDATE_SELECT,
      job: { select: { id: true, title: true, status: true } },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, action: true, metadata: true, createdAt: true },
      },
    },
  });
  if (!candidate) throw ApiError.notFound("Candidate not found");
  return candidate;
}

export async function setCandidateSaved(
  recruiterId: string,
  candidateId: string,
  isSaved: boolean,
) {
  const candidate = await prisma.candidate.updateMany({
    where: { id: candidateId, recruiterId },
    data: { isSaved },
  });
  if (candidate.count !== 1) throw ApiError.notFound("Candidate not found");
  return prisma.candidate.findFirst({
    where: { id: candidateId, recruiterId },
    select: { id: true, fullName: true, isSaved: true },
  });
}

export async function deleteCandidate(
  recruiterId: string,
  candidateId: string,
) {
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, recruiterId },
    select: { id: true, fullName: true },
  });
  if (!candidate) throw ApiError.notFound("Candidate not found");
  await prisma.candidate.delete({ where: { id: candidateId } });
  await prisma.activityLog.create({
    data: {
      recruiterId,
      action: "candidate_deleted",
      entity: "candidate",
      entityId: candidateId,
      metadata: { fullName: candidate.fullName },
    },
  });
  return { ok: true };
}

export async function updateStage(
  recruiterId: string,
  candidateId: string,
  input: z.infer<typeof updateStageSchema>,
) {
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, recruiterId },
    select: { id: true, stage: true, fullName: true, jobId: true },
  });
  if (!candidate) throw ApiError.notFound("Candidate not found");
  if (input.expectedStage && candidate.stage !== input.expectedStage) {
    throw ApiError.conflict(
      "This candidate stage changed. Refresh the page before updating it.",
    );
  }

  const updated = await prisma.$transaction(async (transaction) => {
    const changed = await transaction.candidate.updateMany({
      where: { id: candidateId, recruiterId, stage: candidate.stage },
      data: { stage: input.stage },
    });
    if (changed.count !== 1)
      throw ApiError.conflict(
        "This candidate stage changed. Refresh the page before updating it.",
      );

    if (candidate.stage !== input.stage) {
      await transaction.candidateStageHistory.create({
        data: {
          candidateId,
          fromStage: candidate.stage,
          toStage: input.stage,
          note: input.note,
          changedById: recruiterId,
        },
      });
      await transaction.activityLog.create({
        data: {
          recruiterId,
          jobId: candidate.jobId,
          candidateId,
          action: "candidate_stage_changed",
          entity: "candidate",
          entityId: candidateId,
          metadata: { fromStage: candidate.stage, toStage: input.stage },
        },
      });
    }
    return transaction.candidate.findFirst({
      where: { id: candidateId, recruiterId },
      select: CANDIDATE_SELECT,
    });
  });
  if (!updated) throw ApiError.notFound("Candidate not found");
  if (candidate.stage !== input.stage) {
    await createNotification(recruiterId, {
      type: "STAGE_CHANGE",
      title: "Candidate stage updated",
      body: `${candidate.fullName ?? "Candidate"} moved to ${input.stage.replace(/_/g, " ").toLowerCase()}`,
      link: "/candidates",
      metadata: { candidateId, stage: input.stage },
    });
  }
  return updated;
}

export async function bulkUpdateStage(
  recruiterId: string,
  updates: Array<{
    candidateId: string;
    stage: z.infer<typeof updateStageSchema>["stage"];
    expectedStage?: z.infer<typeof updateStageSchema>["stage"];
  }>,
) {
  const ids = updates.map((item) => item.candidateId);
  const result = await prisma.$transaction(async (transaction) => {
    const existing = await transaction.candidate.findMany({
      where: { recruiterId, id: { in: ids } },
      select: { id: true, stage: true, fullName: true, jobId: true },
    });
    if (existing.length !== ids.length)
      throw ApiError.notFound(
        "One or more candidates were not found in this workspace",
      );
    const byId = new Map(
      existing.map((candidate) => [candidate.id, candidate]),
    );
    const changed: Array<{
      id: string;
      previousStage: string;
      stage: string;
      fullName: string | null;
    }> = [];
    for (const update of updates) {
      const candidate = byId.get(update.candidateId);
      if (!candidate) throw ApiError.notFound("Candidate not found");
      if (update.expectedStage && candidate.stage !== update.expectedStage)
        throw ApiError.conflict(
          "One or more candidates changed since this action. Refresh the list and try again.",
        );
      if (candidate.stage === update.stage) continue;
      const changedRow = await transaction.candidate.updateMany({
        where: { id: candidate.id, recruiterId, stage: candidate.stage },
        data: { stage: update.stage },
      });
      if (changedRow.count !== 1)
        throw ApiError.conflict(
          "One or more candidates changed since this action. Refresh the list and try again.",
        );
      await transaction.candidateStageHistory.create({
        data: {
          candidateId: candidate.id,
          fromStage: candidate.stage,
          toStage: update.stage,
          changedById: recruiterId,
          note: "Bulk stage update",
        },
      });
      await transaction.activityLog.create({
        data: {
          recruiterId,
          jobId: candidate.jobId,
          candidateId: candidate.id,
          action: "candidate_stage_changed",
          entity: "candidate",
          entityId: candidate.id,
          metadata: {
            fromStage: candidate.stage,
            toStage: update.stage,
            bulk: true,
          },
        },
      });
      changed.push({
        id: candidate.id,
        previousStage: candidate.stage,
        stage: update.stage,
        fullName: candidate.fullName,
      });
    }
    return changed;
  });
  await Promise.allSettled(
    result.map((item) =>
      createNotification(recruiterId, {
        type: "STAGE_CHANGE",
        title: "Candidate stage updated",
        body: `${item.fullName ?? "Candidate"} moved to ${item.stage.replace(/_/g, " ").toLowerCase()}`,
        link: "/candidates",
        metadata: { candidateId: item.id, stage: item.stage, bulk: true },
      }),
    ),
  );
  return {
    updated: result.map(({ id, previousStage, stage }) => ({
      id,
      previousStage,
      stage,
    })),
    count: result.length,
  };
}

export async function addCandidateNote(
  recruiterId: string,
  candidateId: string,
  content: string,
) {
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, recruiterId },
    select: { id: true },
  });
  if (!candidate) throw ApiError.notFound("Candidate not found");
  const note = await prisma.recruiterNote.create({
    data: { recruiterId, candidateId, content, isPrivate: true },
    select: {
      id: true,
      content: true,
      isPrivate: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  await prisma.activityLog.create({
    data: {
      recruiterId,
      candidateId,
      action: "candidate_note_added",
      entity: "candidate",
      entityId: candidateId,
    },
  });
  return note;
}

export async function compareCandidates(
  recruiterId: string,
  candidateIds: string[],
) {
  const uniqueIds = [...new Set(candidateIds)];
  if (uniqueIds.length < 2 || uniqueIds.length > 3)
    throw ApiError.badRequest("Select 2-3 different candidates to compare");
  const candidates = await prisma.candidate.findMany({
    where: { recruiterId, id: { in: uniqueIds } },
    select: CANDIDATE_SELECT,
  });
  if (candidates.length !== uniqueIds.length)
    throw ApiError.notFound(
      "One or more candidates were not found in this workspace",
    );
  return candidates;
}

export async function getCandidatesForJob(recruiterId: string, jobId: string) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: { id: true },
  });
  if (!job) throw ApiError.notFound("Job not found");
  const candidates = await prisma.candidate.findMany({
    where: {
      recruiterId,
      OR: [{ jobId }, { evaluations: { some: { jobId } } }],
    },
    orderBy: { createdAt: "desc" },
    select: CANDIDATE_SELECT,
  });
  return candidates
    .map((candidate) => ({
      ...candidate,
      score:
        candidate.evaluations.find((evaluation) => evaluation.jobId === jobId)
          ?.score ?? null,
    }))
    .sort(
      (a, b) =>
        (b.score ?? -1) - (a.score ?? -1) ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
}

export async function findOtherJobMatches(
  recruiterId: string,
  candidateId: string,
) {
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, recruiterId },
    select: {
      id: true,
      jobId: true,
      totalExperienceYears: true,
      skills: { select: { name: true } },
      evaluations: { select: { jobId: true } },
    },
  });
  if (!candidate) throw ApiError.notFound("Candidate not found");
  const evaluatedJobIds = [
    ...new Set(candidate.evaluations.map((evaluation) => evaluation.jobId)),
  ];
  const excludedJobIds = [
    ...new Set([
      ...evaluatedJobIds,
      ...(candidate.jobId ? [candidate.jobId] : []),
    ]),
  ];
  const jobs = await prisma.job.findMany({
    where: {
      recruiterId,
      status: "ACTIVE",
      ...(excludedJobIds.length ? { id: { notIn: excludedJobIds } } : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      title: true,
      department: true,
      location: true,
      experienceMin: true,
      requirements: {
        select: {
          requiredSkills: true,
          preferredSkills: true,
          minExperience: true,
        },
      },
    },
  });
  const candidateSkills = new Set(
    candidate.skills.map((skill) =>
      skill.name.trim().toLocaleLowerCase("en-US"),
    ),
  );
  return jobs
    .map((job) => {
      const requiredSkills = job.requirements?.requiredSkills ?? [];
      const preferredSkills = job.requirements?.preferredSkills ?? [];
      const matchedRequiredSkills = requiredSkills.filter((skill) =>
        candidateSkills.has(skill.trim().toLocaleLowerCase("en-US")),
      );
      const matchedPreferredSkills = preferredSkills.filter((skill) =>
        candidateSkills.has(skill.trim().toLocaleLowerCase("en-US")),
      );
      const skillsCoverage = requiredSkills.length
        ? Math.round(
            (matchedRequiredSkills.length / requiredSkills.length) * 100,
          )
        : null;
      const minimumExperience =
        job.experienceMin ?? job.requirements?.minExperience ?? null;
      const meetsStatedExperience =
        minimumExperience == null || candidate.totalExperienceYears == null
          ? null
          : candidate.totalExperienceYears >= minimumExperience;
      return {
        id: job.id,
        title: job.title,
        department: job.department,
        location: job.location,
        experienceMin: minimumExperience,
        matchedRequiredSkills,
        missingRequiredSkills: requiredSkills.filter(
          (skill) => !matchedRequiredSkills.includes(skill),
        ),
        matchedPreferredSkills,
        skillsCoverage,
        experienceStatus:
          meetsStatedExperience == null
            ? "not documented"
            : meetsStatedExperience
              ? "meets stated minimum"
              : "below stated minimum",
      };
    })
    .sort(
      (left, right) =>
        (right.skillsCoverage ?? -1) - (left.skillsCoverage ?? -1) ||
        right.matchedPreferredSkills.length -
          left.matchedPreferredSkills.length,
    )
    .slice(0, 8);
}
