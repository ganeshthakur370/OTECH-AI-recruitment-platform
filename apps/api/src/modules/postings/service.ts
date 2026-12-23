import { prisma } from "../../lib/prisma";
import { ApiError } from "../../lib/errors";
import { generatePostingSchema } from "./schema";
import { analyzeJobQuality, recommendPlatforms } from "./quality";
import { z } from "zod";

const POSTING_SELECT = {
  id: true,
  platform: true,
  title: true,
  content: true,
  qualityScore: true,
  issues: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listPostings(recruiterId: string) {
  return prisma.jobPosting.findMany({
    where: { recruiterId },
    orderBy: { createdAt: "desc" },
    select: POSTING_SELECT,
  });
}

function buildPostingContent(
  job: {
    title: string;
    description: string;
    department: string | null;
    location: string | null;
    employmentType: string | null;
    experienceMin?: number | null;
    experienceMax?: number | null;
    requirements?: {
      requiredSkills: string[];
      preferredSkills: string[];
      responsibilities: string[];
      certifications: string[];
      minExperience?: number | null;
      maxExperience?: number | null;
    } | null;
  },
  platform: string,
): string {
  const minimumExperience =
    job.experienceMin ?? job.requirements?.minExperience ?? null;
  const maximumExperience =
    job.experienceMax ?? job.requirements?.maxExperience ?? null;
  const experience =
    minimumExperience == null && maximumExperience == null
      ? ""
      : `${minimumExperience ?? "Not specified"}–${maximumExperience ?? "Not specified"} years`;
  const location =
    job.location ??
    (job.employmentType === "REMOTE" ? "Remote" : "Location to be confirmed");
  const roleDetails = [
    job.department ? `Department: ${job.department}` : "",
    `Location: ${location}`,
    job.employmentType
      ? `Employment type: ${job.employmentType.replace(/_/g, " ").toLowerCase()}`
      : "",
    experience ? `Experience: ${experience}` : "",
  ].filter(Boolean);
  const required = job.requirements?.requiredSkills ?? [];
  const preferred = job.requirements?.preferredSkills ?? [];
  const responsibilities = job.requirements?.responsibilities ?? [];
  const certifications = job.requirements?.certifications ?? [];
  const section = (heading: string, items: string[]) =>
    items.length
      ? `${heading}\n${items.map((item) => `• ${item}`).join("\n")}`
      : "";
  const apply =
    "To apply, submit your current resume and a short note describing relevant work. Review the role details and application instructions before publishing.";

  if (platform === "linkedin") {
    return [
      `We’re hiring: ${job.title}`,
      roleDetails.join(" · "),
      "",
      "About the role",
      job.description,
      section("What you’ll work on", responsibilities),
      section("Required skills", required),
      section("Preferred skills", preferred),
      section("Certifications", certifications),
      "",
      apply,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  if (platform === "naukri") {
    return [
      `Job Title: ${job.title}`,
      roleDetails.join("\n"),
      section("Key Skills", required),
      section("Preferred Skills", preferred),
      section("Responsibilities", responsibilities),
      section("Certifications", certifications),
      "Job Description",
      job.description,
      "",
      apply,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  if (platform === "wellfound") {
    return [
      `Role opportunity: ${job.title}`,
      roleDetails.join(" · "),
      "",
      "The role",
      job.description,
      section("What you’ll own", responsibilities),
      section("What the brief asks for", required),
      section("Additional strengths", preferred),
      "",
      apply,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  if (platform === "internshala") {
    return [
      `Internship / opportunity: ${job.title}`,
      roleDetails.join(" · "),
      "",
      "About the opportunity",
      job.description,
      section("What you will work on", responsibilities),
      section("Essential skills", required),
      section("Good to have", preferred),
      section("Relevant certifications", certifications),
      "",
      "Duration, stipend, start date and learning benefits: add confirmed details in the employer form before publishing.",
      apply,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  return [
    `${job.title}`,
    roleDetails.join(" · "),
    "",
    "Job summary",
    job.description,
    section("Responsibilities", responsibilities),
    section("Qualifications", required),
    section("Preferred qualifications", preferred),
    section("Certifications", certifications),
    "",
    apply,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function generatePosting(
  recruiterId: string,
  input: z.infer<typeof generatePostingSchema>,
) {
  const job = await prisma.job.findFirst({
    where: { id: input.jobId, recruiterId },
    select: {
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
      requirements: true,
    },
  });
  if (!job) throw ApiError.notFound("Job not found");
  const content = input.content ?? buildPostingContent(job, input.platform);
  const quality = analyzeJobQuality(job);
  const issues = quality.issues.map((issue) => issue.message);
  if (!/apply|application|resume|cv/i.test(content))
    issues.push("Add clear application instructions.");
  const qualityScore = Math.max(
    0,
    quality.score - (issues.length > quality.issues.length ? 6 : 0),
  );
  const posting = await prisma.jobPosting.create({
    data: {
      recruiterId,
      jobId: job.id,
      platform: input.platform,
      title: job.title,
      content,
      qualityScore,
      issues,
    },
    select: POSTING_SELECT,
  });
  await prisma.activityLog.create({
    data: {
      recruiterId,
      jobId: job.id,
      action: "posting_generated",
      entity: "job_posting",
      entityId: posting.id,
      metadata: { platform: input.platform },
    },
  });
  return { ...posting, autoPublished: false };
}

export async function getPlatforms(recruiterId: string, jobId?: string) {
  if (!jobId) return recommendPlatforms();
  const job = await prisma.job.findFirst({
    where: { id: jobId, recruiterId },
    select: {
      title: true,
      description: true,
      department: true,
      location: true,
      employmentType: true,
    },
  });
  if (!job) throw ApiError.notFound("Job not found");
  return recommendPlatforms(job);
}
