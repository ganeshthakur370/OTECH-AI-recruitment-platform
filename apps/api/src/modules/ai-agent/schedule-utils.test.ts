import { describe, expect, it } from "vitest";
import {
  parseInterviewDateTime,
  parseLatestInterviewDateTime,
  parseScheduleActionProposal,
  normalizeInterviewCommandTypos,
} from "./schedule-utils";

describe("parseInterviewDateTime", () => {
  const now = new Date("2026-12-20T10:00:00.000Z");

  it("parses dotted p.m. and IST from a natural scheduling sentence", () => {
    const parsed = parseInterviewDateTime(
      "I have all the details needed to schedule interviews on December 30, 2026, at 12:30 p.m. IST.",
      now,
    );
    expect(parsed?.toISOString()).toBe("2026-12-30T07:00:00.000Z");
  });

  it("parses plain 12-hour notation and defaults an unzoned time to IST", () => {
    const parsed = parseInterviewDateTime("December 30, 2026 at 12:30 PM", now);
    expect(parsed?.toISOString()).toBe("2026-12-30T07:00:00.000Z");
  });

  it("parses 24-hour notation with an explicit UTC timezone", () => {
    const parsed = parseInterviewDateTime(
      "December 30, 2026 at 14:45 UTC",
      now,
    );
    expect(parsed?.toISOString()).toBe("2026-12-30T14:45:00.000Z");
  });

  it("preserves the UTC offset and seconds in ISO timestamps", () => {
    const parsed = parseInterviewDateTime("2026-12-29T10:30:00.000Z", now);
    expect(parsed?.toISOString()).toBe("2026-12-29T10:30:00.000Z");
  });

  it("parses numeric date/time with IST", () => {
    const parsed = parseInterviewDateTime("2026-12-30 12:30 IST", now);
    expect(parsed?.toISOString()).toBe("2026-12-30T07:00:00.000Z");
  });

  it("rejects impossible calendar dates and inputs without a time", () => {
    expect(
      parseInterviewDateTime("February 30, 2027 at 2:30 PM IST", now),
    ).toBeNull();
    expect(parseInterviewDateTime("December 30, 2026", now)).toBeNull();
  });
});

describe("parseLatestInterviewDateTime", () => {
  const now = new Date("2026-12-20T10:00:00.000Z");

  it("uses the most recent date/time instead of a stale earlier value", () => {
    const parsed = parseLatestInterviewDateTime(
      [
        "Schedule the interviews for December 30, 2026 at 12:30 PM IST.",
        "Actually, move them to January 5, 2027 at 3:00 PM IST.",
      ],
      now,
    );
    expect(parsed?.toISOString()).toBe("2027-01-05T09:30:00.000Z");
  });

  it("applies a time-only correction to the most recently selected date", () => {
    const parsed = parseLatestInterviewDateTime(
      ["December 30, 2026 at 12:30 PM IST", "Make that 2:15 p.m. IST instead."],
      now,
    );
    expect(parsed?.toISOString()).toBe("2026-12-30T08:45:00.000Z");
  });

  it("combines a date-only reply followed by a time-only reply", () => {
    const parsed = parseLatestInterviewDateTime(["Friday", "2:30 PM IST"], now);
    expect(parsed?.toISOString()).toBe("2026-12-25T09:00:00.000Z");
  });

  it("combines a time-only reply followed by a date-only reply", () => {
    const parsed = parseLatestInterviewDateTime(
      ["2:30 PM IST", "December 30th, 2026"],
      now,
    );
    expect(parsed?.toISOString()).toBe("2026-12-30T09:00:00.000Z");
  });

  it("keeps a date-only reply incomplete until a time is supplied", () => {
    expect(parseLatestInterviewDateTime(["December 30, 2026"], now)).toBeNull();
  });

  it("applies a date-only correction while preserving the selected time", () => {
    const parsed = parseLatestInterviewDateTime(
      ["December 30, 2026 at 12:30 PM IST", "Move it to December 31, 2026."],
      now,
    );
    expect(parsed?.toISOString()).toBe("2026-12-31T07:00:00.000Z");
  });
});

describe("parseScheduleActionProposal", () => {
  it("reads the single-interview action block shown in chat", () => {
    const proposal = parseScheduleActionProposal(
      [
        "Action: schedule_interview",
        "Candidate Id: cmy07zuli007l7xmugejqsr6z",
        "Job Id: cmy07z2tk000o7xmusbpi63uz",
        "Scheduled At: 2026-12-29T10:30:00.000Z",
      ].join("\n"),
    );
    expect(proposal).toMatchObject({
      candidateId: "cmy07zuli007l7xmugejqsr6z",
      jobId: "cmy07z2tk000o7xmusbpi63uz",
      scheduledAt: new Date("2026-12-29T10:30:00.000Z"),
      type: "TECHNICAL",
      durationMin: 60,
    });
  });

  it("does not accept an incomplete or unrelated action block", () => {
    expect(parseScheduleActionProposal("Action: list_interviews")).toBeNull();
    expect(
      parseScheduleActionProposal(
        "Action: schedule_interview\nCandidate Id: cmy07zuli007l7xmugejqsr6z",
      ),
    ).toBeNull();
  });
});

describe("normalizeInterviewCommandTypos", () => {
  it("corrects the repeated-letter typo from the chat example", () => {
    expect(normalizeInterviewCommandTypos("list interviewws")).toBe(
      "list interviews",
    );
  });
});
