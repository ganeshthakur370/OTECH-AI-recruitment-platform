export type QualitySeverity = "high" | "medium" | "low";

export type QualityIssue = {
  code: string;
  severity: QualitySeverity;
  message: string;
  suggestion: string;
};

export type JobQualityInput = {
  title: string;
  description: string;
  department?: string | null;
  location: string | null;
  employmentType: string | null;
  experienceMin: number | null;
  experienceMax: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  requirements?: {
    requiredSkills?: string[];
    preferredSkills?: string[];
    minExperience?: number | null;
    maxExperience?: number | null;
    responsibilities?: string[];
    certifications?: string[];
  } | null;
};

export function analyzeJobQuality(job: JobQualityInput): {
  score: number;
  issues: QualityIssue[];
  suggestions: string[];
} {
  const issues: QualityIssue[] = [];
  const description = job.description.trim();
  const requirements = job.requirements;
  const add = (
    code: string,
    severity: QualitySeverity,
    message: string,
    suggestion: string,
  ) => {
    issues.push({ code, severity, message, suggestion });
  };

  if (!job.location?.trim() && job.employmentType !== "REMOTE") {
    add(
      "location_missing",
      "high",
      "Work location is not stated.",
      "Add the city/country or explicitly state that the position is remote.",
    );
  }
  if (description.length < 300) {
    add(
      "description_short",
      "medium",
      "The role description is brief and may not explain the work clearly.",
      "Add the team context, role outcomes, day-to-day responsibilities and reporting context.",
    );
  }
  if (!requirements?.requiredSkills?.length) {
    add(
      "required_skills_missing",
      "high",
      "Required skills are not defined as structured job requirements.",
      "Add a concise list of skills that are essential on day one.",
    );
  }
  if (!requirements?.responsibilities?.length) {
    add(
      "responsibilities_missing",
      "medium",
      "Structured responsibilities are missing.",
      "Add three to six concrete outcomes or responsibilities for this role.",
    );
  }
  if (job.experienceMin == null && requirements?.minExperience == null) {
    add(
      "experience_missing",
      "medium",
      "A minimum experience level is not stated.",
      "Specify the expected experience range, or explicitly mark the role as open to all experience levels.",
    );
  }
  const minExperience =
    job.experienceMin ?? requirements?.minExperience ?? null;
  const maxExperience =
    job.experienceMax ?? requirements?.maxExperience ?? null;
  if (
    minExperience != null &&
    maxExperience != null &&
    maxExperience < minExperience
  ) {
    add(
      "experience_range_invalid",
      "high",
      "The maximum experience is lower than the minimum experience.",
      "Correct the experience range so the maximum is equal to or greater than the minimum.",
    );
  }
  if (
    job.salaryMin != null &&
    job.salaryMax != null &&
    job.salaryMax < job.salaryMin
  ) {
    add(
      "salary_range_invalid",
      "high",
      "The maximum compensation is lower than the minimum compensation.",
      "Correct the compensation range or remove the unconfirmed values.",
    );
  }
  if (
    /\b(intern|junior|entry[- ]level|graduate)\b/i.test(job.title) &&
    minExperience != null &&
    minExperience >= 5
  ) {
    add(
      "experience_title_mismatch",
      "medium",
      "The title suggests an early-career role but the minimum experience is five years or more.",
      "Review the title and experience requirement so they describe the same seniority level.",
    );
  }
  if (
    /\b(senior|staff|principal|lead)\b/i.test(job.title) &&
    maxExperience != null &&
    maxExperience < 3
  ) {
    add(
      "seniority_title_mismatch",
      "medium",
      "The title suggests a senior role but the maximum experience is below three years.",
      "Review the role title and experience range for consistency.",
    );
  }
  if ((requirements?.requiredSkills?.length ?? 0) > 15) {
    add(
      "required_skills_too_many",
      "medium",
      "The required-skill list is unusually long.",
      "Separate essential skills from preferred skills and keep the required list focused.",
    );
  }
  if (
    /\b(rockstar|ninja|guru|wear many hats|etc\.?|various duties|other duties as assigned)\b/i.test(
      description,
    )
  ) {
    add(
      "ambiguous_language",
      "low",
      "The description contains vague or informal wording.",
      "Replace vague phrases with specific responsibilities, deliverables and measurable expectations.",
    );
  }
  if (
    !/\b(salary|compensation|pay range|remuneration)\b/i.test(description) &&
    job.salaryMin == null &&
    job.salaryMax == null
  ) {
    add(
      "compensation_not_disclosed",
      "low",
      "Compensation is not disclosed.",
      "Consider adding a confirmed salary range or a clear statement about when compensation is shared.",
    );
  }

  const deduction = issues.reduce(
    (sum, issue) =>
      sum +
      (issue.severity === "high" ? 20 : issue.severity === "medium" ? 12 : 6),
    0,
  );
  const score = Math.max(0, 100 - deduction);
  return {
    score,
    issues,
    suggestions: issues.map((issue) => issue.suggestion),
  };
}

export type PlatformId =
  "linkedin" | "naukri" | "indeed" | "wellfound" | "internshala";

export type PlatformRecommendation = {
  id: PlatformId;
  name: string;
  url: string;
  recommended: boolean;
  reason: string;
};

export function recommendPlatforms(
  job?: Pick<
    JobQualityInput,
    "title" | "description" | "department" | "location" | "employmentType"
  >,
): PlatformRecommendation[] {
  const context =
    `${job?.title ?? ""} ${job?.description ?? ""} ${job?.department ?? ""}`.toLowerCase();
  const location = (job?.location ?? "").toLowerCase();
  const indiaLocation =
    /\b(india|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|gurugram|gurgaon|noida|ahmedabad)\b/.test(
      location,
    );
  const startupRole =
    /\b(startup|start-up|early.stage|venture.backed|seed stage|series [a-f])\b/.test(
      context,
    );
  const earlyCareer =
    job?.employmentType === "INTERNSHIP" ||
    /\b(internship|intern|trainee|apprentice|fresher|graduate program|entry.level)\b/.test(
      context,
    );
  return [
    {
      id: "linkedin",
      name: "LinkedIn",
      url: "https://www.linkedin.com/talent/job-posting/post",
      recommended: true,
      reason:
        "A broad professional-network channel for role visibility and recruiter outreach.",
    },
    {
      id: "naukri",
      name: "Naukri",
      url: "https://enterprise.naukri.com/recruit/login",
      recommended: indiaLocation,
      reason: indiaLocation
        ? "The role is based in India, where Naukri is a relevant general hiring channel."
        : "Consider this India-focused channel when hiring for roles based in India.",
    },
    {
      id: "indeed",
      name: "Indeed",
      url: "https://in.indeed.com/hire/post-job",
      recommended: true,
      reason:
        "A broad job-search channel that can complement professional-network outreach.",
    },
    {
      id: "wellfound",
      name: "Wellfound",
      url: "https://reach.wellfound.com/post-a-job",
      recommended: startupRole,
      reason: startupRole
        ? "The role brief mentions a startup or venture-backed context."
        : "Most relevant when the employer or role is explicitly startup-focused.",
    },
    {
      id: "internshala",
      name: "Internshala",
      url: "https://internshala.com/post-job/",
      recommended: indiaLocation && earlyCareer,
      reason:
        indiaLocation && earlyCareer
          ? "The India-based role is internship, trainee or fresher focused, matching Internshala’s early-career audience."
          : "Most relevant for India-based internships, trainee and fresher openings.",
    },
  ];
}
