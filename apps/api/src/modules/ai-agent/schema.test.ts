import { describe, expect, it } from "vitest";
import {
  confirmationSchema,
  conversationSchema,
  toolCallSchema,
} from "./schema";

describe("AI tool input validation", () => {
  it("accepts only enumerated tool names and structured args", () => {
    expect(
      toolCallSchema.safeParse({
        tool: "search_candidates",
        args: { search: "React" },
      }).success,
    ).toBe(true);
    expect(
      toolCallSchema.safeParse({
        tool: "recommend_posting_platforms",
        args: { jobId: "clw1234567890123456789012" },
      }).success,
    ).toBe(true);
    expect(
      toolCallSchema.safeParse({
        tool: "prepare_platform_posting",
        args: { jobId: "clw1234567890123456789012", platform: "internshala" },
      }).success,
    ).toBe(true);
    expect(
      toolCallSchema.safeParse({
        tool: "schedule_interviews",
        args: {
          interviews: [
            {
              candidateId: "clw1234567890123456789012",
              jobId: "clw1234567890123456789013",
              scheduledAt: "2026-12-30T09:00:00.000Z",
            },
            {
              candidateId: "clw1234567890123456789014",
              jobId: "clw1234567890123456789013",
              scheduledAt: "2026-12-30T09:00:00.000Z",
            },
          ],
        },
      }).success,
    ).toBe(true);
    expect(
      toolCallSchema.safeParse({
        tool: "execute_sql",
        args: { sql: "DROP TABLE candidates" },
      }).success,
    ).toBe(false);
  });
  it("requires a bounded confirmation token", () => {
    expect(
      confirmationSchema.safeParse({ token: "x".repeat(32) }).success,
    ).toBe(true);
    expect(confirmationSchema.safeParse({ token: "short" }).success).toBe(
      false,
    );
  });
});

describe("AI conversation validation", () => {
  it("accepts a persistent conversation identifier and longer voice transcripts", () => {
    expect(
      conversationSchema.safeParse({
        message: "voice transcript ".repeat(350),
        sessionId: "c".repeat(25),
      }).success,
    ).toBe(true);
  });
  it("rejects empty messages and oversized session identifiers", () => {
    expect(conversationSchema.safeParse({ message: "   " }).success).toBe(
      false,
    );
    expect(
      conversationSchema.safeParse({
        message: "hello",
        sessionId: "x".repeat(65),
      }).success,
    ).toBe(false);
  });
});
