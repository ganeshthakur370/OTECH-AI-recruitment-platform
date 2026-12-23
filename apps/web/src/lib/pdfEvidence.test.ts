import { describe, expect, it } from "vitest";
import { findEvidenceItems } from "./pdfEvidence";

describe("PDF evidence text matching", () => {
  it("matches an excerpt split across multiple PDF text items", () => {
    const matches = findEvidenceItems(
      ["Experienced in", "Java", "and Spring", "Boot services"],
      ["Java and Spring Boot"],
    );
    expect([...matches].sort()).toEqual([1, 2, 3]);
  });

  it("does not highlight generic one-word evidence", () => {
    expect(
      findEvidenceItems(["Built systems for a growing team"], ["team"]).size,
    ).toBe(0);
  });

  it("uses conservative token overlap when the PDF line order differs", () => {
    const matches = findEvidenceItems(
      ["PostgreSQL database work", "Built reliable APIs"],
      ["Built APIs with PostgreSQL"],
    );
    expect([...matches].sort()).toEqual([0, 1]);
  });
});
