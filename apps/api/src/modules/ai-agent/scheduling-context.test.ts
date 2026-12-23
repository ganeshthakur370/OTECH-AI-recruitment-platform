import { describe, expect, it } from "vitest";
import {
  getRequestedCandidateCount,
  hasCalendarDateDetail,
  hasClockTimeDetail,
  hasAcceptedAvailableCandidateOffer,
  isNegativeSchedulingApproval,
  isPositiveSchedulingApproval,
  isScheduleClarificationPrompt,
  isSchedulingStatusCheck,
  isTopBatchScheduleRequest,
  isTopCandidateRankingRequest,
} from "./scheduling-context";

describe("scheduling context", () => {
  it("recognizes natural top-candidate scheduling commands", () => {
    expect(
      isTopBatchScheduleRequest(
        "Pick the top 3 applicants and arrange interviews",
      ),
    ).toBe(true);
    expect(isTopBatchScheduleRequest("Schedule the top 3 candidates")).toBe(
      true,
    );
    expect(
      isTopBatchScheduleRequest(
        "Schedule interview for first three candidates",
      ),
    ).toBe(true);
    expect(
      isTopBatchScheduleRequest(
        "Schedule them individually for December 29, 2026 at 2:30 PM IST",
      ),
    ).toBe(false);
    expect(isTopBatchScheduleRequest("Interview the best two applicants")).toBe(
      true,
    );
    expect(isTopBatchScheduleRequest("What are the top 3 candidates?")).toBe(
      false,
    );
    expect(
      isTopCandidateRankingRequest(
        "I ranked the top 3 candidates for Java Full Stack Developer",
      ),
    ).toBe(true);
    expect(isTopCandidateRankingRequest("Show me the top 3 applicants")).toBe(
      true,
    );
    expect(isTopCandidateRankingRequest("What are the top 3 candidates?")).toBe(
      false,
    );
  });

  it("uses the latest explicit candidate-count correction", () => {
    expect(getRequestedCandidateCount("Pick the top 3 candidates")).toBe(3);
    expect(
      getRequestedCandidateCount(
        "Pick the top 3 candidates; actually make that 2",
      ),
    ).toBe(2);
    expect(
      getRequestedCandidateCount(
        "Pick the top 3 candidates, but go with the 2 you have",
      ),
    ).toBe(2);
    expect(getRequestedCandidateCount("Schedule the top 12 candidates")).toBe(
      12,
    );
    expect(getRequestedCandidateCount("Schedule the top 0 candidates")).toBe(0);
    expect(getRequestedCandidateCount("Actually, make it 2 instead")).toBe(2);
    expect(getRequestedCandidateCount("Change to 2 candidates")).toBe(2);
    expect(getRequestedCandidateCount("Schedule only 2 candidates")).toBe(2);
    expect(getRequestedCandidateCount("Take the first 2 candidates")).toBe(2);
    expect(getRequestedCandidateCount("Use the 2 available candidates")).toBe(
      2,
    );
    expect(
      getRequestedCandidateCount("Only two candidates are available"),
    ).toBeNull();
    expect(
      getRequestedCandidateCount("December 30, 2026 at 12:30 PM IST"),
    ).toBeNull();
    expect(
      getRequestedCandidateCount("Make it 2:30 PM IST instead"),
    ).toBeNull();
    expect(getRequestedCandidateCount("Make it 2 p.m. IST instead")).toBeNull();
  });

  it("identifies whether a date or a clock time is still missing", () => {
    expect(hasCalendarDateDetail("December 30, 2026")).toBe(true);
    expect(hasClockTimeDetail("12:30 p.m. IST")).toBe(true);
    expect(hasCalendarDateDetail("12:30 p.m. IST")).toBe(false);
    expect(hasClockTimeDetail("December 30, 2026")).toBe(false);
  });

  it("recognizes scheduling clarification prompts", () => {
    expect(
      isScheduleClarificationPrompt(
        "What future date and time should I use for all 3 interviews?",
      ),
    ).toBe(true);
    expect(
      isScheduleClarificationPrompt(
        "Would you like me to schedule the 2 available candidate(s), or wait for more evaluations?",
      ),
    ).toBe(true);
    expect(
      isScheduleClarificationPrompt(
        "I am processing the schedule requests now and will confirm once the workspace tools lock in the times.",
      ),
    ).toBe(true);
    expect(
      isScheduleClarificationPrompt(
        "jobId: Invalid input: expected string, received undefined. Please provide or correct that information.",
      ),
    ).toBe(true);
  });

  it("accepts common affirmative replies but rejects a wait/rejection", () => {
    expect(
      isPositiveSchedulingApproval("Yes, go ahead and schedule them"),
    ).toBe(true);
    expect(
      isPositiveSchedulingApproval("Sure, use the available candidates"),
    ).toBe(true);
    expect(isPositiveSchedulingApproval("The available ones are fine")).toBe(
      true,
    );
    expect(
      isPositiveSchedulingApproval("Only two candidates are available"),
    ).toBe(false);
    expect(isPositiveSchedulingApproval("Use the available candidates")).toBe(
      true,
    );
    expect(
      isPositiveSchedulingApproval("Schedule the 2 available candidates"),
    ).toBe(true);
    expect(isPositiveSchedulingApproval("No, schedule the candidates")).toBe(
      true,
    );
    expect(isPositiveSchedulingApproval("Should I schedule them?")).toBe(false);
    expect(isPositiveSchedulingApproval("That works for me")).toBe(true);
    expect(isPositiveSchedulingApproval("2 is fine")).toBe(true);
    expect(isPositiveSchedulingApproval("The two are fine")).toBe(true);
    expect(isPositiveSchedulingApproval("Those are fine")).toBe(true);
    expect(isPositiveSchedulingApproval("Go with the two you have")).toBe(true);
    expect(isPositiveSchedulingApproval("No, make it 2 instead")).toBe(true);
    expect(isNegativeSchedulingApproval("No, make it 2 instead")).toBe(false);
    expect(
      isPositiveSchedulingApproval("No, schedule the available candidates"),
    ).toBe(true);
    expect(isPositiveSchedulingApproval("No, wait for more evaluations")).toBe(
      false,
    );
    expect(
      isNegativeSchedulingApproval("No, schedule the available candidates"),
    ).toBe(false);
    expect(isNegativeSchedulingApproval("No, wait for more evaluations")).toBe(
      true,
    );
    expect(isNegativeSchedulingApproval("No, schedule the candidates")).toBe(
      false,
    );
    expect(isNegativeSchedulingApproval("Later")).toBe(true);
    expect(isNegativeSchedulingApproval("Schedule them later today")).toBe(
      false,
    );
  });

  it("remembers approval while the assistant asks for the missing date/time", () => {
    const history = [
      {
        role: "ASSISTANT" as const,
        content:
          "Would you like me to schedule the 2 available candidate(s), or wait for more evaluations?",
      },
      {
        role: "USER" as const,
        content: "Yes, schedule the available candidates.",
      },
      {
        role: "ASSISTANT" as const,
        content: "What future date and time should I use?",
      },
    ];
    expect(
      hasAcceptedAvailableCandidateOffer(
        history,
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(true);
    const withCountCorrection = [
      ...history,
      { role: "USER" as const, content: "Make it 2 candidates." },
    ];
    expect(
      hasAcceptedAvailableCandidateOffer(
        withCountCorrection,
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(true);
    expect(
      hasAcceptedAvailableCandidateOffer(
        [
          history[0]!,
          { role: "USER", content: "No, schedule the available candidates." },
        ],
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(true);
  });

  it("allows a date/time reply to confirm the available subset, but honors a later rejection", () => {
    const offer = [
      {
        role: "ASSISTANT" as const,
        content:
          "Would you like me to schedule the 2 available candidates, or wait for more evaluations?",
      },
    ];
    expect(
      hasAcceptedAvailableCandidateOffer(
        offer,
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(true);
    expect(
      hasAcceptedAvailableCandidateOffer(
        [...offer, { role: "USER", content: "No, wait for more evaluations." }],
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(false);
    expect(
      hasAcceptedAvailableCandidateOffer(
        [
          ...offer,
          { role: "USER", content: "Yes, schedule them." },
          { role: "USER", content: "No, wait for more evaluations." },
        ],
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(false);
    expect(
      hasAcceptedAvailableCandidateOffer(
        [
          ...offer,
          { role: "USER", content: "No, wait for more evaluations." },
          { role: "USER", content: "Actually, yes, schedule them." },
        ],
        "December 30, 2026 at 12:30 PM IST",
      ),
    ).toBe(true);
  });
});

describe("interview status checks", () => {
  it("treats direct status questions as a workspace lookup", () => {
    expect(isSchedulingStatusCheck("is it scheduled yet")).toBe(true);
    expect(isSchedulingStatusCheck("has it been scheduled?")).toBe(true);
    expect(isSchedulingStatusCheck("did you schedule the interview?")).toBe(
      true,
    );
    expect(isSchedulingStatusCheck("show me all scheduled interviews")).toBe(
      false,
    );
  });
});
