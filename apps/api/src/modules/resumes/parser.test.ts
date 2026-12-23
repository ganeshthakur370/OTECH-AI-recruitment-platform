import { describe, expect, it } from "vitest";
import {
  constrainParsedResumeToSource,
  extractResumeFallback,
  extractResumeText,
  parsedResumeSchema,
} from "./parser";
import {
  createDocxResumeFixture,
  createPdfResumeFixture,
} from "./testFixtures";

describe("resume parsing evidence guard", () => {
  it("drops unsupported claims and retains facts present in sanitized source text", () => {
    const source = [
      "Alex Morgan",
      "alex.morgan@sample.org",
      "Phone: +1 415 555 0134",
      "Senior Backend Engineer at Northwind Technologies",
      "5 years of professional experience",
      "Skills: Java, Spring Boot, PostgreSQL",
      "Education: Bachelor of Technology",
      "Project: Built a Spring Boot inventory API for PostgreSQL.",
      "Age: 34",
      "Gender: female",
    ].join("\n");
    const fallback = extractResumeFallback(source);
    const parsed = parsedResumeSchema.parse({
      fullName: "Alex Morgan",
      email: "alex.morgan@sample.org",
      phone: "+1 415 555 0134",
      summary: "Award-winning engineer with ten years of experience",
      skills: ["Java", "Spring Boot", "Kubernetes"],
      education: ["Bachelor of Technology", "Doctorate in Computer Science"],
      experienceYears: 10,
      currentTitle: "Senior Backend Engineer",
      currentCompany: "Northwind Technologies",
      projects: [
        "Built a Spring Boot inventory API for PostgreSQL",
        "Led a global AI transformation",
      ],
      certifications: ["AWS Certified Solutions Architect"],
    });
    const safe = constrainParsedResumeToSource(parsed, source, fallback);
    expect(safe.skills).toEqual(
      expect.arrayContaining(["Java", "Spring Boot"]),
    );
    expect(safe.skills).not.toContain("Kubernetes");
    expect(safe.education).toContain("Bachelor of Technology");
    expect(safe.education).not.toContain("Doctorate in Computer Science");
    expect(safe.experienceYears).toBe(5);
    expect(safe.summary).not.toContain("ten years");
    expect(safe.projects).toEqual([
      "Built a Spring Boot inventory API for PostgreSQL",
    ]);
    expect(safe.certifications).toEqual([]);
  });
});

describe("fairness-safe manual resume extraction", () => {
  it("does not retain demographic fields when Gemini is unavailable", () => {
    const source = [
      "Alex Morgan",
      "alex.morgan@sample.org",
      "Gender: Female",
      "Age: 34",
      "Religion: Sikh",
      "Caste: Example",
      "Marital Status: Married",
      "Senior Software Engineer",
      "5 years of professional experience",
      "Skills: TypeScript, React, Node.js",
    ].join("\n");
    const parsed = extractResumeFallback(source);
    const serialized = JSON.stringify(parsed).toLowerCase();
    expect(parsed.fullName).toBe("Alex Morgan");
    expect(parsed.email).toBe("alex.morgan@sample.org");
    expect(parsed.experienceYears).toBe(5);
    expect(serialized).not.toMatch(
      /female|34|sikh|example|married|gender|religion|caste/,
    );
  });
});

describe("generated PDF and DOCX resume extraction", () => {
  it("extracts text and contact evidence from a PDF without a committed binary fixture", async () => {
    const text = await extractResumeText(
      createPdfResumeFixture(),
      "application/pdf",
    );
    expect(text).toContain("avery.stone@example.test");
    expect(text).toMatch(/Skills:\s*Java, Spring Boot, PostgreSQL/i);
    const parsed = extractResumeFallback(text);
    expect(parsed.email).toBe("avery.stone@example.test");
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["Java", "Spring Boot", "PostgreSQL"]),
    );
  });

  it("extracts text and contact evidence from a generated DOCX", async () => {
    const text = await extractResumeText(
      await createDocxResumeFixture(),
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(text).toContain("avery.stone@example.test");
    expect(text).toMatch(/Skills:\s*Java, Spring Boot, PostgreSQL/i);
    const parsed = extractResumeFallback(text);
    expect(parsed.fullName).toBe("Avery Stone");
    expect(parsed.email).toBe("avery.stone@example.test");
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["Java", "Spring Boot", "PostgreSQL"]),
    );
  });
});
