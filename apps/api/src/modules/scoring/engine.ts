export interface ScoringWeights {
  requiredSkillsWeight: number;
  experienceWeight: number;
  projectWeight: number;
  preferredSkillsWeight: number;
  educationWeight: number;
}

export interface ResumeEvidence {
  skills: string[];
  experienceYears: number | null;
  education: string[];
  projects: string[];
  summary: string | null;
}

export interface JobCriteria {
  requiredSkills: string[];
  preferredSkills: string[];
  minExperience: number | null;
  education: string | null;
  certifications: string[];
}

export interface EvaluationResult {
  score: number;
  requiredSkillsScore: number;
  experienceScore: number;
  projectScore: number;
  preferredSkillsScore: number;
  educationScore: number;
  matchedRequirements: string[];
  undocumentedRequirements: string[];
  verifyInInterview: string[];
  evidence: Array<{ category: string; claim: string; excerpt: string | null }>;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  requiredSkillsWeight: 40,
  experienceWeight: 25,
  projectWeight: 20,
  preferredSkillsWeight: 10,
  educationWeight: 5,
};

const normalize = (value: string) => value.trim().toLocaleLowerCase("en-US");
const unique = (values: string[]) => [
  ...new Set(values.map(normalize).filter(Boolean)),
];

export function stripFairnessSensitiveText(text: string): string {
  return text
    .replace(
      /\b(?:date of birth|dob|age|gender|sex|marital status|religion|caste|nationality|photo|photograph)\s*[:-]?\s*[^\n]*/gi,
      "",
    )
    .replace(/\b(?:male|female|non-binary|married|unmarried)\b/gi, "")
    .replace(/\b(?:hindu|muslim|christian|sikh|buddhist|jain)\b/gi, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]{2,}/g, " ");
}

export function calculateCandidateScore(
  resume: ResumeEvidence,
  job: JobCriteria,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
): EvaluationResult {
  const allWeights = [
    weights.requiredSkillsWeight,
    weights.experienceWeight,
    weights.projectWeight,
    weights.preferredSkillsWeight,
    weights.educationWeight,
  ];
  const totalWeight = allWeights.reduce((sum, weight) => sum + weight, 0);
  const safeWeights =
    totalWeight > 0
      ? allWeights.map((weight) => (weight / totalWeight) * 100)
      : [40, 25, 20, 10, 5];

  const resumeSkills = unique(resume.skills);
  const required = unique(job.requiredSkills);
  const preferred = unique(job.preferredSkills);
  const projectsText = normalize(resume.projects.join(" "));
  const educationText = normalize(resume.education.join(" "));

  const matchedRequired = required.filter((skill) =>
    resumeSkills.includes(skill),
  );
  const missingRequired = required.filter(
    (skill) => !resumeSkills.includes(skill),
  );
  const matchedPreferred = preferred.filter((skill) =>
    resumeSkills.includes(skill),
  );
  const requiredSkillsScore = required.length
    ? (matchedRequired.length / required.length) * 100
    : 0;
  const preferredSkillsScore = preferred.length
    ? (matchedPreferred.length / preferred.length) * 100
    : 0;
  const experienceScore =
    job.minExperience == null
      ? resume.experienceYears == null
        ? 0
        : 100
      : resume.experienceYears == null
        ? 0
        : Math.min(
            100,
            (resume.experienceYears / Math.max(job.minExperience, 1)) * 100,
          );
  const projectSkills = [...required, ...preferred].filter((skill) =>
    projectsText.includes(skill),
  );
  const projectScore =
    required.length + preferred.length > 0
      ? (projectSkills.length / unique([...required, ...preferred]).length) *
        100
      : resume.projects.length > 0
        ? 100
        : 0;
  const educationScore = job.education
    ? educationText.includes(normalize(job.education))
      ? 100
      : 0
    : resume.education.length > 0
      ? 100
      : 0;

  const scores = [
    requiredSkillsScore,
    experienceScore,
    projectScore,
    preferredSkillsScore,
    educationScore,
  ];
  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        scores.reduce(
          (sum, item, index) => sum + (item * safeWeights[index]) / 100,
          0,
        ),
      ),
    ),
  );
  const evidence = [
    ...matchedRequired.map((skill) => ({
      category: "required_skill",
      claim: `Resume lists required skill: ${skill}`,
      excerpt: skill,
    })),
    ...matchedPreferred.map((skill) => ({
      category: "preferred_skill",
      claim: `Resume lists preferred skill: ${skill}`,
      excerpt: skill,
    })),
    ...(resume.experienceYears == null
      ? []
      : [
          {
            category: "experience",
            claim: `${resume.experienceYears} years of experience stated`,
            excerpt: `${resume.experienceYears} years`,
          },
        ]),
    ...projectSkills.map((skill) => ({
      category: "project",
      claim: `Project section references ${skill}`,
      excerpt: skill,
    })),
    ...resume.education.map((item) => ({
      category: "education",
      claim: `Education listed: ${item}`,
      excerpt: item,
    })),
  ];

  const verifyInInterview = [
    ...missingRequired.map(
      (skill) => `Verify practical experience with ${skill}`,
    ),
    ...(resume.experienceYears == null
      ? ["Confirm relevant years of experience"]
      : []),
    ...(job.education && educationScore === 0
      ? [`Verify education requirement: ${job.education}`]
      : []),
    ...job.certifications
      .filter(
        (cert) =>
          !normalize(resume.summary || "").includes(normalize(cert)) &&
          !educationText.includes(normalize(cert)),
      )
      .map((cert) => `Verify certification: ${cert}`),
  ];

  return {
    score,
    requiredSkillsScore: Math.round(requiredSkillsScore),
    experienceScore: Math.round(experienceScore),
    projectScore: Math.round(projectScore),
    preferredSkillsScore: Math.round(preferredSkillsScore),
    educationScore: Math.round(educationScore),
    matchedRequirements: [...matchedRequired, ...matchedPreferred],
    undocumentedRequirements: missingRequired,
    verifyInInterview,
    evidence,
  };
}
