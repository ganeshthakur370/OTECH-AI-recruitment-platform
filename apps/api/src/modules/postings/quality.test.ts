import { describe, expect, it } from "vitest";
import { analyzeJobQuality, recommendPlatforms } from "./quality";

const baseJob = {
  title: "Junior Backend Developer",
  description: "Build and maintain backend services with the engineering team.",
  location: "Kolkata, India",
  employmentType: "FULL_TIME",
  experienceMin: 6,
  experienceMax: 8,
  salaryMin: null,
  salaryMax: null,
  requirements: {
    requiredSkills: [],
    preferredSkills: [],
    responsibilities: [],
    certifications: [],
  },
};

describe("job brief quality", () => {
  it("returns evidence-based issues and concrete suggestions", () => {
    const result = analyzeJobQuality(baseJob);
    expect(result.score).toBeLessThan(100);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "description_short",
        "required_skills_missing",
        "responsibilities_missing",
        "experience_title_mismatch",
      ]),
    );
    expect(result.suggestions.length).toBe(result.issues.length);
  });

  it("recommends India-relevant channels and startup channels only when supported by the brief", () => {
    const recommendations = recommendPlatforms({
      ...baseJob,
      description: "Join our early-stage startup and build the platform.",
    });
    expect(
      recommendations.find((item) => item.id === "naukri")?.recommended,
    ).toBe(true);
    expect(
      recommendations.find((item) => item.id === "wellfound")?.recommended,
    ).toBe(true);
    expect(
      recommendations.find((item) => item.id === "linkedin")?.recommended,
    ).toBe(true);
    expect(
      recommendations.find((item) => item.id === "internshala")?.recommended,
    ).toBe(false);
    expect(
      recommendPlatforms({ ...baseJob, employmentType: "INTERNSHIP" }).find(
        (item) => item.id === "internshala",
      )?.recommended,
    ).toBe(true);
  });
});
