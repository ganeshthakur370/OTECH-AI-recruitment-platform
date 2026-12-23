import { createHash, randomUUID } from "crypto";
import { mkdir, readFile, writeFile, unlink } from "fs/promises";
import path from "path";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { config } from "../../config";
import { buildPagination, paginationSchema } from "../../lib/paginate";
import { emitRecruiterEvent } from "../../sockets";
import {
  ResumeFileBuffer,
  extractResumeArchive,
  validateResumeFile,
} from "./archive";
import { extractResumeText, parseResumeText } from "./parser";
import {
  calculateCandidateScore,
  DEFAULT_SCORING_WEIGHTS,
} from "../scoring/engine";

const RESUME_SELECT = {
  id: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  status: true,
  score: true,
  error: true,
  createdAt: true,
  updatedAt: true,
  candidate: { select: { id: true, fullName: true, email: true } },
  batch: { select: { id: true, status: true } },
} as const;

export const resumeListSchema = paginationSchema.extend({
  batchId: z.string().cuid().optional(),
  status: z
    .enum(["QUEUED", "EXTRACTING", "PARSING", "SCORED", "FAILED"])
    .optional(),
});

type PendingFile = ResumeFileBuffer;
const STORAGE_DIR = path.resolve(config.uploads.dir);
const MAX_TOTAL_BYTES = config.uploads.maxTotalUncompressedMB * 1024 * 1024;
const scheduledBatches = new Set<string>();
let activeFiles = 0;
const waiting: Array<{ recruiterId: string; batchId: string }> = [];
const CONCURRENCY = 4;
const ACTIVE_BATCH_LIMIT = 1;
const WORKER_ID = `${process.env.HOSTNAME ?? "otech-api"}:${process.pid}:${randomUUID()}`;
const WORKER_LEASE_MS = 3 * 60 * 1000;
const WORKER_HEARTBEAT_MS = 30 * 1000;
const WORKER_POLL_MS = 2500;
let workerPoller: NodeJS.Timeout | null = null;
let recoveryRunning = false;

export async function listResumes(
  recruiterId: string,
  input: z.infer<typeof resumeListSchema>,
) {
  const { skip, take } = buildPagination(input.page, input.pageSize);
  const where = {
    recruiterId,
    ...(input.batchId
      ? { batchFiles: { some: { batchId: input.batchId } } }
      : {}),
    ...(input.status ? { status: input.status } : {}),
  };
  const [resumes, total] = await Promise.all([
    prisma.resume.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: RESUME_SELECT,
    }),
    prisma.resume.count({ where }),
  ]);
  return { resumes, total, page: input.page, pageSize: input.pageSize };
}

export async function getResume(recruiterId: string, resumeId: string) {
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, recruiterId },
    select: {
      ...RESUME_SELECT,
      textContent: true,
      parsedData: true,
      evaluations: {
        select: { id: true, score: true, jobId: true, createdAt: true },
      },
    },
  });
  if (!resume) throw ApiError.notFound("Resume not found");
  return resume;
}

export async function getBatch(recruiterId: string, batchId: string) {
  const batch = await prisma.resumeBatch.findFirst({
    where: { id: batchId, recruiterId },
    include: {
      files: {
        orderBy: { createdAt: "asc" },
        include: {
          resume: {
            select: {
              id: true,
              status: true,
              score: true,
              error: true,
              candidate: { select: { id: true, fullName: true } },
            },
          },
        },
      },
    },
  });
  if (!batch) throw ApiError.notFound("Resume batch not found");
  return batch;
}

export async function listBatches(recruiterId: string) {
  return prisma.resumeBatch.findMany({
    where: { recruiterId },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      recruiterId: true,
      jobId: true,
      status: true,
      totalFiles: true,
      processedFiles: true,
      failedFiles: true,
      startedAt: true,
      completedAt: true,
      createdAt: true,
      job: { select: { id: true, title: true } },
    },
  });
}

function safeDisplayName(name: string): string {
  const base = Array.from(path.basename(name.replace(/\\/g, "/")))
    .filter((character) => character.charCodeAt(0) >= 32)
    .join("")
    .trim();
  return base.slice(0, 180) || "resume";
}

async function expandUploads(input: PendingFile[]): Promise<PendingFile[]> {
  const expanded: PendingFile[] = [];
  for (const file of input) {
    if (path.extname(file.originalName).toLowerCase() === ".zip") {
      expanded.push(
        ...(await extractResumeArchive(file.buffer, file.originalName)),
      );
    } else {
      await validateResumeFile(file);
      expanded.push(file);
    }
    if (expanded.length > config.uploads.maxBatchFiles)
      throw ApiError.badRequest(
        `A batch can contain at most ${config.uploads.maxBatchFiles} resumes`,
      );
    const size = expanded.reduce(
      (sum, entry) => sum + entry.buffer.byteLength,
      0,
    );
    if (size > MAX_TOTAL_BYTES)
      throw ApiError.badRequest(
        "Batch exceeds the total uncompressed size limit",
      );
  }
  if (!expanded.length)
    throw ApiError.badRequest("No supported PDF or DOCX resumes were uploaded");
  return expanded;
}

export async function createBatch(
  recruiterId: string,
  jobId: string,
  uploads: PendingFile[],
) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: { id: true },
  });
  if (!job) throw ApiError.notFound("Job not found");
  if (!uploads.length)
    throw ApiError.badRequest("Select at least one resume file");

  const expanded = await expandUploads(uploads);
  const seenHashes = new Set<string>();
  const files = expanded.filter((file) => {
    const hash = createHash("sha256").update(file.buffer).digest("hex");
    if (seenHashes.has(hash)) return false;
    seenHashes.add(hash);
    return true;
  });
  await mkdir(STORAGE_DIR, { recursive: true });
  const batch = await prisma.resumeBatch.create({
    data: { recruiterId, jobId, status: "QUEUED", totalFiles: files.length },
  });
  const storedPaths: string[] = [];
  const createdResumeIds: string[] = [];
  try {
    for (const file of files) {
      const originalName = safeDisplayName(file.originalName);
      const contentHash = createHash("sha256")
        .update(file.buffer)
        .digest("hex");
      let resume = await prisma.resume.findFirst({
        where: { recruiterId, contentHash },
        select: { id: true, status: true },
      });
      let needsEvaluation = true;
      if (resume) {
        const previousEvaluation = await prisma.evaluation.findFirst({
          where: { recruiterId, jobId, resumeId: resume.id },
          select: { id: true },
        });
        needsEvaluation = !previousEvaluation;
        if (!needsEvaluation && resume.status !== "SCORED") {
          await prisma.resume.update({
            where: { id: resume.id },
            data: { status: "SCORED", error: null },
          });
          resume = { ...resume, status: "SCORED" };
        }
        if (needsEvaluation && resume.status !== "QUEUED") {
          await prisma.resume.update({
            where: { id: resume.id },
            data: { status: "QUEUED", error: null },
          });
          resume = { ...resume, status: "QUEUED" };
        }
      }
      if (!resume) {
        const storedName = `${randomUUID()}${path.extname(originalName).toLowerCase()}`;
        const targetPath = path.join(STORAGE_DIR, storedName);
        await writeFile(targetPath, file.buffer, { flag: "wx", mode: 0o600 });
        storedPaths.push(targetPath);
        resume = await prisma.resume.create({
          data: {
            recruiterId,
            batchId: batch.id,
            fileName: originalName,
            storedName,
            mimeType: file.mimeType,
            fileSize: file.buffer.byteLength,
            contentHash,
            status: "QUEUED",
          },
          select: { id: true, status: true },
        });
        createdResumeIds.push(resume.id);
      }
      await prisma.batchFile.create({
        data: {
          batchId: batch.id,
          originalName,
          status: needsEvaluation ? "QUEUED" : "SCORED",
          resumeId: resume.id,
          processedAt: needsEvaluation ? null : new Date(),
        },
      });
    }
  } catch (error) {
    await Promise.all(
      storedPaths.map((storedPath) =>
        unlink(storedPath).catch(() => undefined),
      ),
    );
    if (createdResumeIds.length) {
      await prisma.resume.deleteMany({
        where: { id: { in: createdResumeIds }, recruiterId },
      });
    }
    await prisma.resumeBatch.delete({ where: { id: batch.id } });
    throw error;
  }
  const queuedCount = await prisma.batchFile.count({
    where: { batchId: batch.id, status: "QUEUED" },
  });
  if (queuedCount === 0) {
    await prisma.resumeBatch.update({
      where: { id: batch.id },
      data: {
        status: "COMPLETED",
        processedFiles: files.length,
        completedAt: new Date(),
      },
    });
  } else {
    enqueueBatch(recruiterId, batch.id);
  }
  return getBatch(recruiterId, batch.id);
}

function enqueueBatch(recruiterId: string, batchId: string): void {
  if (scheduledBatches.has(batchId)) return;
  scheduledBatches.add(batchId);
  waiting.push({ recruiterId, batchId });
  void drainQueue();
}

async function drainQueue(): Promise<void> {
  while (activeFiles < ACTIVE_BATCH_LIMIT && waiting.length > 0) {
    const next = waiting.shift();
    if (!next) break;
    activeFiles += 1;
    void processBatch(next.recruiterId, next.batchId)
      .catch((error) =>
        logger.error(
          {
            batchId: next.batchId,
            error: error instanceof Error ? error.message : "Unknown error",
          },
          "Resume batch worker failed",
        ),
      )
      .finally(() => {
        activeFiles -= 1;
        scheduledBatches.delete(next.batchId);
        void drainQueue();
      });
  }
}

async function processBatch(
  recruiterId: string,
  batchId: string,
): Promise<void> {
  const claimedAt = new Date();

  const leaseToken = `${WORKER_ID}:${randomUUID()}`;

  const claim = await prisma.resumeBatch.updateMany({
    where: { id: batchId, recruiterId, status: "QUEUED" },
    data: {
      status: "PROCESSING",
      startedAt: claimedAt,
      workerId: leaseToken,
      lockedAt: claimedAt,
    },
  });
  if (claim.count !== 1) return;

  const batch = await prisma.resumeBatch.findFirst({
    where: { id: batchId, recruiterId, workerId: leaseToken },
  });
  if (!batch) return;
  const heartbeat = setInterval(() => {
    void prisma.resumeBatch
      .updateMany({
        where: {
          id: batchId,
          recruiterId,
          workerId: leaseToken,
          status: "PROCESSING",
        },
        data: { lockedAt: new Date() },
      })
      .catch(() => undefined);
  }, WORKER_HEARTBEAT_MS);
  heartbeat.unref?.();

  try {
    await prisma.batchFile.updateMany({
      where: { batchId, status: "QUEUED", resumeId: null },
      data: {
        status: "FAILED",
        error: "Resume file metadata is missing",
        processedAt: new Date(),
      },
    });
    const pendingFiles = await prisma.batchFile.findMany({
      where: { batchId, status: "QUEUED", resumeId: { not: null } },
      include: { resume: true },
      orderBy: { createdAt: "asc" },
    });
    for (let start = 0; start < pendingFiles.length; start += CONCURRENCY) {
      const group = pendingFiles.slice(start, start + CONCURRENCY);
      await Promise.all(
        group.map(async (batchFile) => {
          if (!batchFile.resume) return;
          await processOneResume(
            recruiterId,
            batchId,
            batch.jobId,
            batchFile.id,
            batchFile.resume.id,
            batchFile.originalName,
            batchFile.resume.storedName,
            batchFile.resume.mimeType,
            leaseToken,
          );
        }),
      );
      await prisma.resumeBatch.updateMany({
        where: {
          id: batchId,
          recruiterId,
          workerId: leaseToken,
          status: "PROCESSING",
        },
        data: { lockedAt: new Date() },
      });
    }

    const [processedFiles, failedFiles, queuedFiles] = await Promise.all([
      prisma.batchFile.count({ where: { batchId, status: "SCORED" } }),
      prisma.batchFile.count({ where: { batchId, status: "FAILED" } }),
      prisma.batchFile.count({
        where: { batchId, status: { in: ["QUEUED", "EXTRACTING", "PARSING"] } },
      }),
    ]);
    const status =
      queuedFiles > 0
        ? "QUEUED"
        : batch.totalFiles > 0 && failedFiles === batch.totalFiles
          ? "FAILED"
          : "COMPLETED";
    await prisma.resumeBatch.updateMany({
      where: { id: batchId, recruiterId, workerId: leaseToken },
      data: {
        processedFiles,
        failedFiles,
        status,
        workerId: null,
        lockedAt: null,
        ...(queuedFiles === 0 ? { completedAt: new Date() } : {}),
      },
    });
    emitRecruiterEvent(recruiterId, "resume:batch-progress", {
      batchId,
      status,
      totalFiles: batch.totalFiles,
      processedFiles,
      failedFiles,
    });
  } catch (error) {
    await prisma.resumeBatch
      .updateMany({
        where: { id: batchId, recruiterId, workerId: leaseToken },
        data: { status: "QUEUED", workerId: null, lockedAt: null },
      })
      .catch(() => undefined);
    throw error;
  } finally {
    clearInterval(heartbeat);
  }
}

class WorkerLeaseLostError extends Error {
  constructor() {
    super("Resume worker lease was reclaimed by another worker");
    this.name = "WorkerLeaseLostError";
  }
}

async function processOneResume(
  recruiterId: string,
  batchId: string,
  jobId: string | null,
  batchFileId: string,
  resumeId: string,
  originalName: string,
  storedName: string,
  mimeType: string,
  workerId: string,
): Promise<void> {
  try {
    const lease = await prisma.resumeBatch.updateMany({
      where: { id: batchId, recruiterId, workerId, status: "PROCESSING" },
      data: { lockedAt: new Date() },
    });
    if (lease.count !== 1) throw new WorkerLeaseLostError();

    const fileClaim = await prisma.batchFile.updateMany({
      where: { id: batchFileId, batchId, status: "QUEUED" },
      data: { status: "EXTRACTING", workerId, error: null },
    });
    if (fileClaim.count !== 1) return;
    await prisma.resume.update({
      where: { id: resumeId },
      data: { status: "EXTRACTING", error: null },
    });
    emitRecruiterEvent(recruiterId, "resume:file-progress", {
      batchId,
      resumeId,
      fileName: originalName,
      status: "EXTRACTING",
    });

    const buffer = await readFile(path.join(STORAGE_DIR, storedName));
    const rawText = await extractResumeText(buffer, mimeType);
    if (!rawText.trim())
      throw new Error("No readable text was found in this document");

    const parsingClaim = await prisma.batchFile.updateMany({
      where: { id: batchFileId, batchId, workerId, status: "EXTRACTING" },
      data: { status: "PARSING" },
    });
    if (parsingClaim.count !== 1) throw new WorkerLeaseLostError();
    await prisma.resume.update({
      where: { id: resumeId },
      data: { status: "PARSING" },
    });
    emitRecruiterEvent(recruiterId, "resume:file-progress", {
      batchId,
      resumeId,
      fileName: originalName,
      status: "PARSING",
    });

    const { parsed, mode } = await parseResumeText(rawText, recruiterId);
    const job = jobId
      ? await prisma.job.findFirst({
          where: { id: jobId, recruiterId },
          include: { requirements: true },
        })
      : null;
    const weightsRecord =
      job && jobId
        ? ((await prisma.scoringProfile.findFirst({
            where: { recruiterId, jobId },
          })) ??
          (await prisma.scoringProfile.findFirst({
            where: { recruiterId, jobId: null },
          })))
        : null;
    const result =
      job && jobId
        ? calculateCandidateScore(
            {
              skills: parsed.skills,
              experienceYears: parsed.experienceYears,
              education: parsed.education,
              projects: parsed.projects,
              summary: parsed.summary,
            },
            {
              requiredSkills: job.requirements?.requiredSkills ?? [],
              preferredSkills: job.requirements?.preferredSkills ?? [],
              minExperience:
                job.requirements?.minExperience ?? job.experienceMin,
              education: job.requirements?.education ?? null,
              certifications: job.requirements?.certifications ?? [],
            },
            weightsRecord ?? DEFAULT_SCORING_WEIGHTS,
          )
        : null;

    let candidateId: string | null = null;
    let score: number | null = null;

    await prisma.$transaction(async (tx) => {
      const currentLease = await tx.resumeBatch.updateMany({
        where: { id: batchId, recruiterId, workerId, status: "PROCESSING" },
        data: { lockedAt: new Date() },
      });
      if (currentLease.count !== 1) throw new WorkerLeaseLostError();

      const ownedFile = await tx.batchFile.count({
        where: { id: batchFileId, batchId, workerId, status: "PARSING" },
      });
      if (ownedFile !== 1) throw new WorkerLeaseLostError();

      const priorEvaluation = jobId
        ? await tx.evaluation.findFirst({
            where: { recruiterId, jobId, resumeId },
            select: { candidateId: true, score: true },
          })
        : null;
      if (priorEvaluation) {
        candidateId = priorEvaluation.candidateId;
        score = priorEvaluation.score;
      } else if (job && jobId && result) {
        score = result.score;
        const existingCandidate = parsed.email
          ? await tx.candidate.findFirst({
              where: { recruiterId, email: parsed.email },
            })
          : null;
        const candidate = existingCandidate
          ? await tx.candidate.update({
              where: { id: existingCandidate.id },
              data: {
                score: result.score,
                ...(existingCandidate.jobId ? {} : { jobId }),
                ...(parsed.fullName ? { fullName: parsed.fullName } : {}),
                ...(parsed.phone ? { phone: parsed.phone } : {}),
                ...(parsed.summary ? { summary: parsed.summary } : {}),
                ...(parsed.currentTitle
                  ? { currentTitle: parsed.currentTitle }
                  : {}),
                ...(parsed.currentCompany
                  ? { currentCompany: parsed.currentCompany }
                  : {}),
                ...(parsed.experienceYears == null
                  ? {}
                  : { totalExperienceYears: parsed.experienceYears }),
              },
            })
          : await tx.candidate.create({
              data: {
                recruiterId,
                jobId,
                fullName: parsed.fullName,
                email: parsed.email,
                phone: parsed.phone,
                summary: parsed.summary,
                currentTitle: parsed.currentTitle,
                currentCompany: parsed.currentCompany,
                totalExperienceYears: parsed.experienceYears,
                score,
                skills: { create: parsed.skills.map((name) => ({ name })) },
              },
            });
        candidateId = candidate.id;
        score = result.score;

        if (parsed.skills.length) {
          const existingSkills = await tx.candidateSkill.findMany({
            where: { candidateId: candidate.id },
            select: { name: true },
          });
          const existingNames = new Set(
            existingSkills.map((skill) => skill.name.toLocaleLowerCase()),
          );
          const newSkills = parsed.skills.filter(
            (name) => !existingNames.has(name.toLocaleLowerCase()),
          );
          if (newSkills.length)
            await tx.candidateSkill.createMany({
              data: newSkills.map((name) => ({
                candidateId: candidate.id,
                name,
              })),
            });
        }

        await tx.evaluation.create({
          data: {
            recruiterId,
            candidateId: candidate.id,
            jobId,
            resumeId,
            score: result.score,
            requiredSkillsScore: result.requiredSkillsScore,
            experienceScore: result.experienceScore,
            projectScore: result.projectScore,
            preferredSkillsScore: result.preferredSkillsScore,
            educationScore: result.educationScore,
            matchedRequirements: result.matchedRequirements,
            undocumentedRequirements: result.undocumentedRequirements,
            verifyInInterview: result.verifyInInterview,
            rawEvidence: {
              parserMode: mode,
              experienceYears: parsed.experienceYears,
            },
            evidence: {
              create: result.evidence.map((entry) => ({
                ...entry,
                verified: null,
              })),
            },
          },
        });
      }

      await tx.resume.update({
        where: { id: resumeId },
        data: {
          status: "SCORED",
          textContent: rawText,
          parsedData: parsed,
          extractedSkills: parsed.skills,
          score,
          candidateId,
          error: null,
        },
      });
      const completedFile = await tx.batchFile.updateMany({
        where: { id: batchFileId, batchId, workerId, status: "PARSING" },
        data: {
          status: "SCORED",
          processedAt: new Date(),
          error: null,
          workerId: null,
        },
      });
      if (completedFile.count !== 1) throw new WorkerLeaseLostError();
      await tx.activityLog.create({
        data: {
          recruiterId,
          jobId,
          candidateId,
          action: "resume_processed",
          entity: "resume",
          entityId: resumeId,
          metadata: { batchId, parserMode: mode, score },
        },
      });
    });

    emitRecruiterEvent(recruiterId, "resume:file-progress", {
      batchId,
      resumeId,
      fileName: originalName,
      status: "SCORED",
      score,
      candidateId,
    });
  } catch (error) {
    if (error instanceof WorkerLeaseLostError) return;
    const reason =
      error instanceof Error
        ? error.message.slice(0, 500)
        : "Resume processing failed";

    const markedFailed = await prisma
      .$transaction(async (tx) => {
        const currentLease = await tx.resumeBatch.updateMany({
          where: { id: batchId, recruiterId, workerId, status: "PROCESSING" },
          data: { lockedAt: new Date() },
        });
        if (currentLease.count !== 1) return false;
        const fileUpdate = await tx.batchFile.updateMany({
          where: {
            id: batchFileId,
            batchId,
            workerId,
            status: { in: ["EXTRACTING", "PARSING"] },
          },
          data: {
            status: "FAILED",
            error: reason,
            processedAt: new Date(),
            workerId: null,
          },
        });
        if (fileUpdate.count !== 1) return false;
        await tx.resume.update({
          where: { id: resumeId },
          data: { status: "FAILED", error: reason },
        });
        return true;
      })
      .catch(() => false);
    if (markedFailed)
      emitRecruiterEvent(recruiterId, "resume:file-progress", {
        batchId,
        resumeId,
        fileName: originalName,
        status: "FAILED",
        error: reason,
      });
  }
}
export async function retryFailedFiles(recruiterId: string, batchId: string) {
  const batch = await prisma.resumeBatch.findFirst({
    where: { id: batchId, recruiterId },
  });
  if (!batch) throw ApiError.notFound("Resume batch not found");
  if (batch.status === "QUEUED" || batch.status === "PROCESSING")
    throw ApiError.badRequest("This batch is still processing");
  const failed = await prisma.batchFile.findMany({
    where: { batchId, status: "FAILED", resumeId: { not: null } },
    select: { id: true, resumeId: true },
  });
  if (!failed.length)
    throw ApiError.badRequest("This batch has no failed files to retry");
  await prisma.$transaction([
    prisma.batchFile.updateMany({
      where: { batchId, status: "FAILED" },
      data: {
        status: "QUEUED",
        workerId: null,
        error: null,
        processedAt: null,
      },
    }),
    prisma.resume.updateMany({
      where: {
        id: { in: failed.map((file) => file.resumeId as string) },
        recruiterId,
      },
      data: { status: "QUEUED", error: null },
    }),
    prisma.resumeBatch.update({
      where: { id: batchId },
      data: {
        status: "QUEUED",
        failedFiles: 0,
        completedAt: null,
        workerId: null,
        lockedAt: null,
      },
    }),
  ]);
  enqueueBatch(recruiterId, batchId);
  return getBatch(recruiterId, batchId);
}

export async function readResumeFile(recruiterId: string, resumeId: string) {
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, recruiterId },
    select: { storedName: true, fileName: true, mimeType: true },
  });
  if (!resume) throw ApiError.notFound("Resume not found");
  return {
    ...resume,
    buffer: await readFile(path.join(STORAGE_DIR, resume.storedName)),
  };
}

export async function deleteResume(recruiterId: string, resumeId: string) {
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, recruiterId },
    select: { id: true, storedName: true, fileName: true },
  });
  if (!resume) throw ApiError.notFound("Resume not found");
  await prisma.resume.delete({ where: { id: resumeId } });
  await unlink(path.join(STORAGE_DIR, resume.storedName)).catch(
    (error: unknown) => {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code !== "ENOENT"
      )
        throw error;
    },
  );
  return { ok: true, fileName: resume.fileName };
}

export async function resumeQueuedWork(): Promise<void> {
  if (recoveryRunning) return;
  recoveryRunning = true;
  try {
    const staleBefore = new Date(Date.now() - WORKER_LEASE_MS);
    const stale = await prisma.resumeBatch.findMany({
      where: {
        status: "PROCESSING",
        OR: [{ lockedAt: null }, { lockedAt: { lt: staleBefore } }],
      },
      select: { id: true, recruiterId: true },
      take: 25,
      orderBy: { createdAt: "asc" },
    });
    if (stale.length) {
      await Promise.all(
        stale.map((batch) =>
          prisma.$transaction(async (tx) => {
            const reclaimed = await tx.resumeBatch.updateMany({
              where: {
                id: batch.id,
                recruiterId: batch.recruiterId,
                status: "PROCESSING",
                OR: [{ lockedAt: null }, { lockedAt: { lt: staleBefore } }],
              },
              data: { status: "QUEUED", workerId: null, lockedAt: null },
            });
            if (reclaimed.count !== 1) return;
            await tx.batchFile.updateMany({
              where: {
                batchId: batch.id,
                status: { in: ["EXTRACTING", "PARSING"] },
              },
              data: { status: "QUEUED", workerId: null, error: null },
            });
            await tx.resume.updateMany({
              where: {
                batchId: batch.id,
                status: { in: ["EXTRACTING", "PARSING"] },
              },
              data: { status: "QUEUED", error: null },
            });
          }),
        ),
      );
    }
    const pending = await prisma.resumeBatch.findMany({
      where: { status: "QUEUED" },
      select: { id: true, recruiterId: true },
      take: 25,
      orderBy: { createdAt: "asc" },
    });
    for (const batch of pending) enqueueBatch(batch.recruiterId, batch.id);
  } finally {
    recoveryRunning = false;
  }
}

export function startResumeWorker(): void {
  if (workerPoller) return;
  const recover = () => {
    void resumeQueuedWork().catch((error) =>
      logger.error(
        { error: error instanceof Error ? error.message : "Unknown error" },
        "Resume queue recovery failed",
      ),
    );
  };
  recover();
  workerPoller = setInterval(recover, WORKER_POLL_MS);
  workerPoller.unref?.();
}

export function stopResumeWorker(): void {
  if (workerPoller) clearInterval(workerPoller);
  workerPoller = null;
}
