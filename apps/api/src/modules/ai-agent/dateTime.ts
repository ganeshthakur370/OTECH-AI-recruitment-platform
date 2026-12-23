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

export function parseInterviewDateTime(value: string): Date | null {
  const text = value.toLocaleLowerCase("en-US");
  const timeMatch = text.match(
    /\b(0?[1-9]|1[0-2]|2[0-3])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?=\s|$|[,.])|\b([01]?\d|2[0-3]):([0-5]\d)\b/i,
  );
  if (!timeMatch) return null;
  let hour = Number(timeMatch[1] ?? timeMatch[4]);
  const minute = Number(timeMatch[2] ?? timeMatch[5] ?? 0);
  const meridiem = (timeMatch[3] ?? "").replace(/\./g, "").toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;

  const zoneMatch = text.match(
    /\b(IST|UTC|GMT|EST|EDT|CST|CDT|MST|MDT|PST|PDT|BST)\b/i,
  );
  const zoneOffsets: Record<string, string> = {
    IST: "+05:30",
    UTC: "+00:00",
    GMT: "+00:00",
    EST: "-05:00",
    EDT: "-04:00",
    CST: "-06:00",
    CDT: "-05:00",
    MST: "-07:00",
    MDT: "-06:00",
    PST: "-08:00",
    PDT: "-07:00",
    BST: "+01:00",
  };
  const defaultOffset = zoneMatch
    ? zoneOffsets[zoneMatch[1]!.toUpperCase()]!
    : "+05:30";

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
    const offset = explicitIso[7];
    const isoYear = Number(explicitIso[1]),
      isoMonth = Number(explicitIso[2]),
      isoDay = Number(explicitIso[3]);
    const isoCalendar = new Date(Date.UTC(isoYear, isoMonth - 1, isoDay));
    if (
      isoCalendar.getUTCFullYear() !== isoYear ||
      isoCalendar.getUTCMonth() + 1 !== isoMonth ||
      isoCalendar.getUTCDate() !== isoDay
    )
      return null;
    const iso = `${explicitIso[1]}-${explicitIso[2]}-${explicitIso[3]}T${String(inlineHour).padStart(2, "0")}:${String(inlineMinute).padStart(2, "0")}:00${offset ? (offset.toLowerCase() === "z" ? "Z" : offset.length === 5 && !offset.includes(":") ? `${offset.slice(0, 3)}:${offset.slice(3)}` : offset) : defaultOffset}`;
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
    const today = kolkataDateParts();
    let year = Number(monthMatch[3] ?? today.year);
    const monthDay = Number(monthMatch[2]);
    const proposed = new Date(
      `${year}-${String(month).padStart(2, "0")}-${String(monthDay).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00${defaultOffset}`,
    );
    if (!monthMatch[3] && proposed.getTime() <= Date.now()) year += 1;
    dateParts = { year, month, day: monthDay };
  } else {
    const today = kolkataDateParts();
    const weekdayMatch = text.match(
      /\b(?:(next|this|this coming|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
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
      const relativeDays = text.match(/\bin\s+(\d{1,2})\s+days?\b/i);
      const dayOffset = /\bday after tomorrow\b/i.test(text)
        ? 2
        : relativeDays
          ? Number(relativeDays[1])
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
  const result = new Date(
    `${dateParts.year}-${String(dateParts.month).padStart(2, "0")}-${String(dateParts.day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00${defaultOffset}`,
  );
  if (Number.isNaN(result.getTime())) return null;
  const calendarCheck = new Date(
    Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day),
  );
  if (
    calendarCheck.getUTCFullYear() !== dateParts.year ||
    calendarCheck.getUTCMonth() + 1 !== dateParts.month ||
    calendarCheck.getUTCDate() !== dateParts.day
  )
    return null;
  return result;
}
