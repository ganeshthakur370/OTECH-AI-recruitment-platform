import { prisma } from "../../lib/prisma";
import { ApiError } from "../../lib/errors";
import {
  updateProfileSchema,
  updatePrefsSchema,
  scoringWeightsSchema,
} from "./schema";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { config } from "../../config";

const PUBLIC_SELECT = {
  id: true,
  email: true,
  fullName: true,
  isDemo: true,
  phone: true,
  jobTitle: true,
  company: true,
  department: true,
  location: true,
  intro: true,
  linkedin: true,
  avatarUrl: true,
  coverUrl: true,
  notificationsEnabled: true,
  createdAt: true,
} as const;

export async function getProfile(recruiterId: string) {
  const recruiter = await prisma.recruiter.findUnique({
    where: { id: recruiterId },
    select: {
      ...PUBLIC_SELECT,
      profile: { select: { notificationPrefs: true } },
      scoringProfiles: true,
    },
  });
  if (!recruiter) throw ApiError.notFound("Recruiter not found");

  const [jobCount, resumeCount, shortlistedCount, interviewCount] =
    await Promise.all([
      prisma.job.count({ where: { recruiterId } }),
      prisma.resume.count({ where: { recruiterId, status: "SCORED" } }),
      prisma.candidate.count({ where: { recruiterId, stage: "SHORTLISTED" } }),
      prisma.interview.count({ where: { recruiterId } }),
    ]);
  const defaultWeights =
    recruiter.scoringProfiles.find((profile) => profile.jobId === null) ?? null;

  return {
    ...recruiter,
    profile: { notificationPrefs: recruiter.profile?.notificationPrefs || {} },
    scoringProfile: defaultWeights,
    aiStatus: {
      configured: Boolean(config.gemini.apiKey),
      model: config.gemini.model,
      quotaManagedByProvider: true,
    },
    stats: { jobCount, resumeCount, shortlistedCount, interviewCount },
  };
}

export async function updateProfile(
  recruiterId: string,
  input: z.infer<typeof updateProfileSchema>,
) {
  return prisma.recruiter.update({
    where: { id: recruiterId },
    data: input,
    select: PUBLIC_SELECT,
  });
}

export async function updateProfileImage(
  recruiterId: string,
  kind: "avatar" | "cover",
  publicUrl: string,
) {
  return prisma.recruiter.update({
    where: { id: recruiterId },
    data:
      kind === "avatar" ? { avatarUrl: publicUrl } : { coverUrl: publicUrl },
    select: PUBLIC_SELECT,
  });
}

export async function updateNotificationPrefs(
  recruiterId: string,
  input: z.infer<typeof updatePrefsSchema>,
) {
  const preferences = input.notificationPrefs as
    Prisma.InputJsonValue | undefined;
  return prisma.recruiter.update({
    where: { id: recruiterId },
    data: {
      ...(input.notificationsEnabled === undefined
        ? {}
        : { notificationsEnabled: input.notificationsEnabled }),
      ...(preferences === undefined
        ? {}
        : {
            profile: {
              upsert: {
                create: { notificationPrefs: preferences },
                update: { notificationPrefs: preferences },
              },
            },
          }),
    },
    select: PUBLIC_SELECT,
  });
}

export async function updateScoringWeights(
  recruiterId: string,
  input: z.infer<typeof scoringWeightsSchema>,
  jobId?: string,
) {
  if (jobId) {
    const job = await prisma.job.findFirst({
      where: { id: jobId, recruiterId },
      select: { id: true },
    });
    if (!job) throw ApiError.notFound("Job not found");
  }
  const existing = await prisma.scoringProfile.findFirst({
    where: { recruiterId, jobId: jobId ?? null },
  });
  if (existing)
    return prisma.scoringProfile.update({
      where: { id: existing.id },
      data: input,
    });
  return prisma.scoringProfile.create({
    data: { recruiterId, jobId: jobId ?? null, ...input },
  });
}

export async function exportWorkspace(recruiterId: string) {
  const [
    recruiter,
    jobs,
    candidates,
    resumes,
    evaluations,
    interviews,
    postings,
    notifications,
    activityLogs,
  ] = await Promise.all([
    prisma.recruiter.findUnique({
      where: { id: recruiterId },
      select: PUBLIC_SELECT,
    }),
    prisma.job.findMany({
      where: { recruiterId },
      include: { requirements: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.candidate.findMany({
      where: { recruiterId },
      include: { skills: true, stages: true, notes: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.resume.findMany({
      where: { recruiterId },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        contentHash: true,
        parsedData: true,
        status: true,
        error: true,
        score: true,
        candidateId: true,
        createdAt: true,
      },
    }),
    prisma.evaluation.findMany({
      where: { recruiterId },
      include: { evidence: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.interview.findMany({
      where: { recruiterId },
      include: { questions: true },
      orderBy: { scheduledAt: "desc" },
    }),
    prisma.jobPosting.findMany({
      where: { recruiterId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.notification.findMany({
      where: { recruiterId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.activityLog.findMany({
      where: { recruiterId },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  if (!recruiter) throw ApiError.notFound("Recruiter not found");
  return {
    exportedAt: new Date().toISOString(),
    recruiter,
    jobs,
    candidates,
    resumes,
    evaluations,
    interviews,
    postings,
    notifications,
    activityLogs,
  };
}
