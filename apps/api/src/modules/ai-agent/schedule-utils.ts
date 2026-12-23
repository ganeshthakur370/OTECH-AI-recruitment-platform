function kolkataDateParts(date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  const value = new Date(Date.UTC(year, month - 1, day));
  return (
    value.getUTCFullYear() === year &&
    value.getUTCMonth() + 1 === month &&
    value.getUTCDate() === day
  );
}

function naturalLanguageOffset(text: string): string {
  if (/\b(?:utc|gmt)\b/i.test(text) && !/\b(?:utc|gmt)\s*[+-]/i.test(text))
    return "+00:00";
  if (/\b(?:ist|india standard time)\b/i.test(text)) return "+05:30";
  const offset = text.match(/\b(?:utc|gmt)\s*([+-])(\d{1,2})(?::?(\d{2}))?\b/i);
  if (offset)
    return `${offset[1]}${offset[2]!.padStart(2, "0")}:${(offset[3] ?? "00").padStart(2, "0")}`;
  return "+05:30";
}

export function parseInterviewDateTime(
  value: string,
  now = new Date(),
): Date | null {
  const text = value.toLocaleLowerCase("en-US");
  const isoDateTimeMatch = text.match(
    /\b(20\d{2}-\d{2}-\d{2}t\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:z|[+-]\d{2}:?\d{2}))\b/i,
  );
  if (isoDateTimeMatch) {
    const isoDate = new Date(isoDateTimeMatch[1]!);
    return Number.isNaN(isoDate.getTime()) ? null : isoDate;
  }
  const timeMatch = text.match(
    /\b(0?[1-9]|1[0-2]|2[0-3])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i,
  );
  if (!timeMatch) return null;
  let hour = Number(timeMatch[1] ?? timeMatch[4]);
  const minute = Number(timeMatch[2] ?? timeMatch[5] ?? 0);
  const meridiem = (timeMatch[3] ?? "").replace(/\./g, "").toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;

  const explicitIso = text.match(
    /\b(20\d{2})-(\d{2})-(\d{2})(?:t|\s+)(?:([01]?\d|2[0-3]):([0-5]\d)(?:\s*(a\.?m\.?|p\.?m\.?))?)?(?:([+-]\d{2}:?\d{2}|z))?\b/i,
  );
  if (explicitIso) {
    const hasInlineTime = explicitIso[4] !== undefined;
    let inlineHour = hasInlineTime ? Number(explicitIso[4]) : hour;
    const inlineMinute = hasInlineTime ? Number(explicitIso[5] ?? 0) : minute;
    const inlineMeridiem = (explicitIso[6] ?? "")
      .replace(/\./g, "")
      .toLowerCase();
    if (inlineMeridiem === "pm" && inlineHour < 12) inlineHour += 12;
    if (inlineMeridiem === "am" && inlineHour === 12) inlineHour = 0;
    const year = Number(explicitIso[1]);
    const month = Number(explicitIso[2]);
    const day = Number(explicitIso[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const offset = explicitIso[7];
    const zone = offset
      ? offset.toLowerCase() === "z"
        ? "Z"
        : offset.length === 5 && !offset.includes(":")
          ? `${offset.slice(0, 3)}:${offset.slice(3)}`
          : offset
      : naturalLanguageOffset(text);
    const iso = `${explicitIso[1]}-${explicitIso[2]}-${explicitIso[3]}T${String(inlineHour).padStart(2, "0")}:${String(inlineMinute).padStart(2, "0")}:00${zone}`;
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const monthMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i,
  );
  let dateParts: { year: number; month: number; day: number };
  if (monthMatch) {
    const names = [
      "jan",
      "feb",
      "mar",
      "apr",
      "may",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ];
    const month =
      names.findIndex((name) => monthMatch[1]!.toLowerCase().startsWith(name)) +
      1;
    const today = kolkataDateParts(now);
    let year = Number(monthMatch[3] ?? today.year);
    const day = Number(monthMatch[2]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const proposed = new Date(
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00${naturalLanguageOffset(text)}`,
    );
    if (!monthMatch[3] && proposed.getTime() <= now.getTime()) year += 1;
    dateParts = { year, month, day };
  } else {
    const today = kolkataDateParts(now);
    const weekdayMatch = text.match(
      /\b(?:(next|this coming|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
    );
    if (weekdayMatch) {
      const weekdayNames = [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ];
      const todayDate = new Date(
        Date.UTC(today.year, today.month - 1, today.day),
      );
      const targetDay = weekdayNames.indexOf(weekdayMatch[2]!.toLowerCase());
      let dayOffset = (targetDay - todayDate.getUTCDay() + 7) % 7;
      if (weekdayMatch[1] && dayOffset === 0) dayOffset = 7;
      if (/^next$/i.test(weekdayMatch[1] ?? "")) dayOffset = dayOffset || 7;
      const date = new Date(
        Date.UTC(today.year, today.month - 1, today.day + dayOffset),
      );
      dateParts = {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
      };
    } else {
      const dayOffset = /\bday after tomorrow\b/i.test(text)
        ? 2
        : /\btomorrow\b/i.test(text)
          ? 1
          : /\btoday\b/i.test(text)
            ? 0
            : -1;
      if (dayOffset < 0) return null;
      const date = new Date(
        Date.UTC(today.year, today.month - 1, today.day + dayOffset),
      );
      dateParts = {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
      };
    }
  }

  const offset = naturalLanguageOffset(text);
  const result = new Date(
    `${dateParts.year}-${String(dateParts.month).padStart(2, "0")}-${String(dateParts.day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00${offset}`,
  );
  return Number.isNaN(result.getTime()) ? null : result;
}

const interviewTimePattern =
  /\b(0?[1-9]|1[0-2]|2[0-3])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i;
const calendarDatePattern =
  /\b20\d{2}-\d{1,2}-\d{1,2}\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\b|\b(?:today|tomorrow|day after tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i;

function kolkataDateTimeParts(value: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

export function parseLatestInterviewDateTime(
  messages: readonly string[],
  now = new Date(),
): Date | null {
  let latest: Date | null = null;
  let selectedDateIso: string | null = null;
  let pendingTimeText: string | null = null;

  const toDateIso = (value: Date): string => {
    const local = kolkataDateTimeParts(value);
    return `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`;
  };

  for (const message of messages) {
    const containsDate = calendarDatePattern.test(message);
    const containsTime = interviewTimePattern.test(message);
    const parsed = parseInterviewDateTime(message, now);

    if (parsed && containsDate && containsTime) {
      latest = parsed;
      selectedDateIso = toDateIso(parsed);
      pendingTimeText = message;
      continue;
    }

    if (containsDate && !containsTime) {
      const dateAnchor = parseInterviewDateTime(`${message} at 12:00 IST`, now);
      if (!dateAnchor) continue;
      selectedDateIso = toDateIso(dateAnchor);

      if (latest) {
        const local = kolkataDateTimeParts(latest);
        const correctedDate = parseInterviewDateTime(
          `${selectedDateIso} ${String(local.hour).padStart(2, "0")}:${String(local.minute).padStart(2, "0")} IST`,
          now,
        );
        if (correctedDate) latest = correctedDate;
      } else if (pendingTimeText) {
        const completed = parseInterviewDateTime(
          `${selectedDateIso} ${pendingTimeText}`,
          now,
        );
        if (completed) latest = completed;
      }
      continue;
    }

    if (containsTime && !containsDate) {
      pendingTimeText = message;
      if (selectedDateIso) {
        const correctedTime = parseInterviewDateTime(
          `${selectedDateIso} ${message}`,
          now,
        );
        if (correctedTime) {
          latest = correctedTime;
          selectedDateIso = toDateIso(correctedTime);
        }
      }
    }
  }

  return latest;
}

export type ScheduleActionProposal = {
  candidateId: string;
  jobId: string;
  scheduledAt: Date;
  type: "TECHNICAL" | "HR" | "MANAGERIAL" | "SCREENING" | "PANEL";
  durationMin: number;
};

export function parseScheduleActionProposal(
  value: string,
): ScheduleActionProposal | null {
  if (!/\b(?:action|tool|function)\s*:\s*schedule_interview\b/i.test(value))
    return null;

  const candidateId = value.match(
    /\bcandidate[\s_-]*id\s*:\s*([a-z0-9_-]+)/i,
  )?.[1];
  const jobId = value.match(/\bjob[\s_-]*id\s*:\s*([a-z0-9_-]+)/i)?.[1];
  const scheduledText = value
    .match(/\bscheduled[\s_-]*at\s*:\s*([^\r\n]+)/i)?.[1]
    ?.trim();
  if (!candidateId || !jobId || !scheduledText) return null;

  const directDate = new Date(scheduledText);
  const scheduledAt = Number.isNaN(directDate.getTime())
    ? parseInterviewDateTime(scheduledText)
    : directDate;
  if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) return null;

  const rawType = value.match(/\btype\s*:\s*([a-z_]+)/i)?.[1]?.toUpperCase();
  const types = ["TECHNICAL", "HR", "MANAGERIAL", "SCREENING", "PANEL"];
  const type = types.includes(rawType ?? "")
    ? (rawType as ScheduleActionProposal["type"])
    : "TECHNICAL";
  const duration = Number(
    value.match(/\bduration[\s_-]*min\s*:\s*(\d+)/i)?.[1],
  );

  return {
    candidateId,
    jobId,
    scheduledAt,
    type,
    durationMin:
      Number.isInteger(duration) && duration >= 15 && duration <= 240
        ? duration
        : 60,
  };
}

export function normalizeInterviewCommandTypos(value: string): string {
  return value
    .replace(/\binterviewws\b/gi, "interviews")
    .replace(/\binterveiw(s?)\b/gi, "interview$1");
}
