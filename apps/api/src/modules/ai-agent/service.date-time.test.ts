import { describe, expect, it } from "vitest";
import { parseInterviewDateTime } from "./dateTime";

describe("parseInterviewDateTime", () => {
  it("parses dotted AM/PM and explicit IST (the reported repeated-prompt bug)", () => {
    const parsed = parseInterviewDateTime(
      "December 30, 2026, at 2:30 p.m. IST",
    );
    expect(parsed?.toISOString()).toBe("2026-12-30T09:00:00.000Z");
  });

  it("parses ordinal dates and compact AM/PM", () => {
    const parsed = parseInterviewDateTime("Dec 30th 2026 at 2:30pm IST");
    expect(parsed?.toISOString()).toBe("2026-12-30T09:00:00.000Z");
  });

  it("respects an explicit UTC timezone", () => {
    const parsed = parseInterviewDateTime("2026-12-30 14:30 UTC");
    expect(parsed?.toISOString()).toBe("2026-12-30T14:30:00.000Z");
  });

  it("defaults unqualified times to the Kolkata workspace timezone", () => {
    const parsed = parseInterviewDateTime("2026-12-30 14:30");
    expect(parsed?.toISOString()).toBe("2026-12-30T09:00:00.000Z");
  });

  it("rejects impossible calendar dates and missing times", () => {
    expect(
      parseInterviewDateTime("February 30, 2027 at 2:30 PM IST"),
    ).toBeNull();
    expect(parseInterviewDateTime("December 30, 2026")).toBeNull();
  });
});
