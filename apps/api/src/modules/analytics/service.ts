import { prisma } from "../../lib/prisma";

export async function getRecruitmentAnalytics(recruiterId: string) {
  const now = new Date();
  const firstMonth = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [
    totalJobs,
    totalCandidates,
    totalResumes,
    activeJobs,
    shortlisted,
    interviews,
    avg,
    stageGroups,
    recentActivity,
    selectedCount,
    rejectedCount,
    aiLogs,
    selectedStageRecords,
    jobsForChart,
    evaluationsForChart,
  ] = await Promise.all([
    prisma.job.count({ where: { recruiterId } }),
    prisma.candidate.count({ where: { recruiterId } }),
    prisma.resume.count({ where: { recruiterId, status: "SCORED" } }),
    prisma.job.count({ where: { recruiterId, status: "ACTIVE" } }),
    prisma.candidate.count({ where: { recruiterId, stage: "SHORTLISTED" } }),
    prisma.interview.count({ where: { recruiterId } }),
    prisma.evaluation.aggregate({
      where: { recruiterId },
      _avg: { score: true },
    }),
    prisma.candidate.groupBy({
      by: ["stage"],
      where: { recruiterId },
      _count: { _all: true },
    }),
    prisma.activityLog.findMany({
      where: { recruiterId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        action: true,
        entity: true,
        createdAt: true,
        metadata: true,
        job: { select: { title: true } },
        candidate: { select: { fullName: true } },
      },
    }),
    prisma.candidate.count({ where: { recruiterId, stage: "SELECTED" } }),
    prisma.candidate.count({ where: { recruiterId, stage: "REJECTED" } }),
    prisma.activityLog.findMany({
      where: {
        recruiterId,
        action: { startsWith: "ai_" },
        createdAt: { gte: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000) },
      },
      select: { action: true, createdAt: true },
    }),
    prisma.candidateStageHistory.findMany({
      where: { toStage: "SELECTED", candidate: { recruiterId } },
      select: { createdAt: true, candidate: { select: { createdAt: true } } },
    }),
    prisma.job.findMany({
      where: { recruiterId },
      select: { id: true, title: true },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.evaluation.findMany({
      where: { recruiterId },
      select: {
        score: true,
        matchedRequirements: true,
        undocumentedRequirements: true,
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    }),
  ]);

  const chartJobIds = jobsForChart.map((job) => job.id);
  const candidatesForChart = chartJobIds.length
    ? await prisma.candidate.findMany({
        where: {
          recruiterId,
          OR: [
            { jobId: { in: chartJobIds } },
            { evaluations: { some: { jobId: { in: chartJobIds } } } },
          ],
        },
        select: {
          jobId: true,
          evaluations: {
            where: { jobId: { in: chartJobIds } },
            select: { jobId: true },
          },
        },
      })
    : [];
  const candidateCountByJob = new Map<string, number>();
  for (const candidate of candidatesForChart) {
    const relatedJobIds = new Set(
      [
        candidate.jobId,
        ...candidate.evaluations.map((evaluation) => evaluation.jobId),
      ].filter((id): id is string => Boolean(id && chartJobIds.includes(id))),
    );
    for (const relatedJobId of relatedJobIds)
      candidateCountByJob.set(
        relatedJobId,
        (candidateCountByJob.get(relatedJobId) ?? 0) + 1,
      );
  }

  const applicationsByMonth = await Promise.all(
    Array.from({ length: 6 }, async (_unused, index) => {
      const start = new Date(
        firstMonth.getFullYear(),
        firstMonth.getMonth() + index,
        1,
      );
      const end = new Date(
        firstMonth.getFullYear(),
        firstMonth.getMonth() + index + 1,
        1,
      );
      const count = await prisma.candidate.count({
        where: { recruiterId, createdAt: { gte: start, lt: end } },
      });
      return {
        month: start.toLocaleString("en-US", { month: "short" }),
        count,
      };
    }),
  );

  const aiUsage = Array.from({ length: 7 }, (_unused, index) => {
    const day = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (6 - index),
    );
    const nextDay = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate() + 1,
    );
    return {
      date: day.toISOString().slice(0, 10),
      count: aiLogs.filter(
        (log) => log.createdAt >= day && log.createdAt < nextDay,
      ).length,
    };
  });

  const stageLabels: Record<string, string> = {
    APPLIED: "Applied",
    UNDER_REVIEW: "Under Review",
    SHORTLISTED: "Shortlisted",
    INTERVIEW_SCHEDULED: "Interview Scheduled",
    INTERVIEW_COMPLETED: "Interview Completed",
    FINAL_REVIEW: "Final Review",
    SELECTED: "Selected",
    REJECTED: "Rejected",
  };

  const recent = recentActivity.map((entry) => ({
    id: entry.id,
    action: entry.action.replace(/_/g, " "),
    target:
      entry.candidate?.fullName ??
      entry.job?.title ??
      entry.entity ??
      "Workspace",
    createdAt: entry.createdAt,
  }));

  const hireDurations = selectedStageRecords
    .map(
      (record) =>
        (record.createdAt.getTime() - record.candidate.createdAt.getTime()) /
        86400000,
    )
    .filter((days) => Number.isFinite(days) && days >= 0);
  const timeToHire = hireDurations.length
    ? Math.round(
        hireDurations.reduce((sum, days) => sum + days, 0) /
          hireDurations.length,
      )
    : null;
  const scoreRanges = [
    { range: "0–19", min: 0, max: 19, count: 0 },
    { range: "20–39", min: 20, max: 39, count: 0 },
    { range: "40–59", min: 40, max: 59, count: 0 },
    { range: "60–79", min: 60, max: 79, count: 0 },
    { range: "80–100", min: 80, max: 100, count: 0 },
  ];
  const matchedSkillCounts = new Map<
    string,
    { label: string; count: number }
  >();
  const undocumentedCounts = new Map<
    string,
    { label: string; count: number }
  >();
  for (const evaluation of evaluationsForChart) {
    const scoreRange = scoreRanges.find(
      (range) => evaluation.score >= range.min && evaluation.score <= range.max,
    );
    if (scoreRange) scoreRange.count += 1;
    for (const requirement of evaluation.matchedRequirements) {
      const key = requirement.trim().toLocaleLowerCase();
      if (key) {
        const current = matchedSkillCounts.get(key);
        matchedSkillCounts.set(key, {
          label: current?.label ?? requirement,
          count: (current?.count ?? 0) + 1,
        });
      }
    }
    for (const requirement of evaluation.undocumentedRequirements) {
      const key = requirement.trim().toLocaleLowerCase();
      if (key) {
        const current = undocumentedCounts.get(key);
        undocumentedCounts.set(key, {
          label: current?.label ?? requirement,
          count: (current?.count ?? 0) + 1,
        });
      }
    }
  }

  return {
    totalApplications: totalCandidates,
    totalJobs,
    totalCandidates,
    totalResumes,
    activeJobs,
    shortlisted,
    interviews,
    selected: selectedCount,
    rejected: rejectedCount,
    shortlistedVsRejected: [
      { stage: "Shortlisted", count: shortlisted },
      { stage: "Rejected", count: rejectedCount },
    ],
    candidatesPerJob: jobsForChart.map((job) => ({
      jobId: job.id,
      title: job.title,
      count: candidateCountByJob.get(job.id) ?? 0,
    })),
    matchScoreDistribution: scoreRanges.map(({ range, count }) => ({
      range,
      count,
    })),
    frequentMatchedSkills: [...matchedSkillCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    undocumentedRequirements: [...undocumentedCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    applicationsByMonth,
    candidatesByStage: stageGroups.map((item) => ({
      stage: stageLabels[item.stage] ?? item.stage,
      count: item._count._all,
    })),
    averageScore: Math.round(avg._avg.score ?? 0),
    timeToHire,
    aiUsage,
    recentActivity: recent,
  };
}

export async function getJobAnalytics(recruiterId: string, jobId: string) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: { id: true, title: true },
  });
  if (!job) return { job: null };

  const [candidates, evaluations] = await Promise.all([
    prisma.candidate.findMany({
      where: {
        recruiterId,
        OR: [{ jobId }, { evaluations: { some: { jobId } } }],
      },
      select: { id: true, stage: true },
    }),
    prisma.evaluation.findMany({
      where: { recruiterId, jobId },
      select: { score: true },
    }),
  ]);
  const stageCounts: Record<string, number> = {};
  for (const candidate of candidates)
    stageCounts[candidate.stage] = (stageCounts[candidate.stage] ?? 0) + 1;
  const averageScore = evaluations.length
    ? Math.round(
        evaluations.reduce((sum, evaluation) => sum + evaluation.score, 0) /
          evaluations.length,
      )
    : 0;
  const scoreDistribution = [
    { range: "0–19", min: 0, max: 19, count: 0 },
    { range: "20–39", min: 20, max: 39, count: 0 },
    { range: "40–59", min: 40, max: 59, count: 0 },
    { range: "60–79", min: 60, max: 79, count: 0 },
    { range: "80–100", min: 80, max: 100, count: 0 },
  ];
  for (const evaluation of evaluations) {
    const bucket = scoreDistribution.find(
      (item) => evaluation.score >= item.min && evaluation.score <= item.max,
    );
    if (bucket) bucket.count += 1;
  }
  return {
    job,
    totalCandidates: candidates.length,
    evaluationCount: evaluations.length,
    stageDistribution: stageCounts,
    averageScore,
    scoreDistribution: scoreDistribution.map(({ range, count }) => ({
      range,
      count,
    })),
  };
}

export async function getAIAnalytics(recruiterId: string) {
  const logs = await prisma.activityLog.findMany({
    where: {
      recruiterId,
      action: { startsWith: "ai_" },
      createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
  const toolUsage: Record<string, number> = {};
  const toolCalls = logs.filter((log) => log.action === "ai_tool_called");
  const durations: number[] = [];
  let completedCalls = 0;
  toolCalls.forEach((log) => {
    const metadata =
      log.metadata &&
      typeof log.metadata === "object" &&
      !Array.isArray(log.metadata)
        ? (log.metadata as Record<string, unknown>)
        : {};
    const tool = typeof metadata.tool === "string" ? metadata.tool : "other";
    toolUsage[tool] = (toolUsage[tool] ?? 0) + 1;
    if (metadata.resultType === "completed") completedCalls += 1;
    if (
      typeof metadata.durationMs === "number" &&
      Number.isFinite(metadata.durationMs) &&
      metadata.durationMs >= 0
    )
      durations.push(metadata.durationMs);
  });
  return {
    totalCalls: logs.length,
    toolCallCount: toolCalls.length,
    completionRate: toolCalls.length
      ? Math.round((completedCalls / toolCalls.length) * 100)
      : 0,
    averageProcessingTimeMs: durations.length
      ? Math.round(
          durations.reduce((sum, value) => sum + value, 0) / durations.length,
        )
      : null,
    toolUsage,
    recent: logs.slice(0, 10),
  };
}
