import { describe, expect, it } from "vitest";
import {
  calculateCandidateScore,
  DEFAULT_SCORING_WEIGHTS,
  stripFairnessSensitiveText,
} from "./engine";

describe("candidate scoring", () => {
  const job = {
    requiredSkills: ["React", "TypeScript"],
    preferredSkills: ["Docker"],
    minExperience: 3,
    education: "Bachelor",
    certifications: [],
  };
  it("computes transparent weighted scores from evidence", () => {
    const result = calculateCandidateScore(
      {
        skills: ["React", "TypeScript", "Docker"],
        experienceYears: 3,
        education: ["Bachelor of Technology"],
        projects: ["Built a React, TypeScript, and Docker platform"],
        summary: null,
      },
      job,
    );
    expect(result.score).toBe(100);
    expect(result.requiredSkillsScore).toBe(100);
    expect(result.matchedRequirements).toEqual(
      expect.arrayContaining(["react", "typescript", "docker"]),
    );
  });
  it("treats missing values as zero evidence rather than inventing facts", () => {
    const result = calculateCandidateScore(
      {
        skills: [],
        experienceYears: null,
        education: [],
        projects: [],
        summary: null,
      },
      job,
    );
    expect(result.score).toBe(0);
    expect(result.undocumentedRequirements).toEqual(["react", "typescript"]);
    expect(result.verifyInInterview.length).toBeGreaterThan(0);
  });
  it("normalizes custom weights and safely falls back for zero weights", () => {
    const evidence = {
      skills: ["React"],
      experienceYears: 3,
      education: [],
      projects: ["React"],
      summary: null,
    };
    const custom = calculateCandidateScore(evidence, job, {
      ...DEFAULT_SCORING_WEIGHTS,
      requiredSkillsWeight: 100,
      experienceWeight: 0,
      projectWeight: 0,
      preferredSkillsWeight: 0,
      educationWeight: 0,
    });
    expect(custom.score).toBe(50);
    const zero = calculateCandidateScore(evidence, job, {
      requiredSkillsWeight: 0,
      experienceWeight: 0,
      projectWeight: 0,
      preferredSkillsWeight: 0,
      educationWeight: 0,
    });
    expect(Number.isFinite(zero.score)).toBe(true);
  });
  it("strips protected-trait text before rule-based extraction", () => {
    const sanitized = stripFairnessSensitiveText(
      "Age: 34\nGender: female\nCaste: ABC\nReligion: Sikh\nSkills: React, PostgreSQL",
    );
    expect(sanitized).not.toMatch(/34|female|ABC|Sikh/i);
    expect(sanitized).toContain("React");
  });
});
