import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, formatRelativeTime } from "./format";

describe("shared formatting helpers", () => {
  it("handles missing and invalid numeric values explicitly", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatNumber(1200)).not.toBe("—");
  });
  it("formats dates without throwing on invalid input", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not-a-date")).toBe("—");
    expect(formatDate("2026-01-15T00:00:00.000Z")).not.toBe("—");
  });
  it("uses relative date labels with a supplied clock for deterministic tests", () => {
    const now = Date.parse("2026-01-01T00:00:00.000Z");
    expect(formatRelativeTime("2026-01-01T00:00:00.000Z", now)).toBe("now");
    expect(formatRelativeTime(null, now)).toBe("—");
  });
});
