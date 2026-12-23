import { describe, expect, it } from "vitest";
import { bulkUpdateStageSchema, updateStageSchema } from "./schema";

const firstId = "c123456789012345678901234";
const secondId = "c123456789012345678901235";

describe("bulk candidate stage validation", () => {
  it("accepts up to 100 unique recruiter-scoped candidate stage updates", () => {
    const result = bulkUpdateStageSchema.safeParse({
      updates: [
        { candidateId: firstId, stage: "SHORTLISTED" },
        { candidateId: secondId, stage: "INTERVIEW_SCHEDULED" },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects duplicate candidate IDs to avoid ambiguous updates", () => {
    const result = bulkUpdateStageSchema.safeParse({
      updates: [
        { candidateId: firstId, stage: "SHORTLISTED" },
        { candidateId: firstId, stage: "REJECTED" },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects unknown fields and batches over the limit", () => {
    expect(
      bulkUpdateStageSchema.safeParse({
        updates: [
          {
            candidateId: firstId,
            stage: "SHORTLISTED",
            recruiterId: "attacker",
          },
        ],
      }).success,
    ).toBe(false);
    const updates = Array.from({ length: 101 }, (_, index) => ({
      candidateId: `c${String(index).padStart(24, "0")}`,
      stage: "APPLIED",
    }));
    expect(bulkUpdateStageSchema.safeParse({ updates }).success).toBe(false);
  });
});

describe("single candidate stage validation", () => {
  it("accepts an expected stage for stale-update protection", () => {
    expect(
      updateStageSchema.safeParse({
        stage: "SHORTLISTED",
        expectedStage: "UNDER_REVIEW",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid expected stages and unexpected fields", () => {
    expect(
      updateStageSchema.safeParse({
        stage: "SHORTLISTED",
        expectedStage: "NOT_A_STAGE",
      }).success,
    ).toBe(false);
    expect(
      updateStageSchema.safeParse({
        stage: "SHORTLISTED",
        recruiterId: "attacker",
      }).success,
    ).toBe(false);
  });
});
