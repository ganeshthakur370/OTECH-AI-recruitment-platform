export type SchedulingHistoryEntry = {
  role: "USER" | "ASSISTANT";
  content: string;
};

const scheduleActionPattern =
  /\b(schedule|book|arrange|set up|create|organize|fix)\b[\s\S]{0,120}\binterviews?\b|\binterviews?\b[\s\S]{0,120}\b(schedule|book|arrange|set up|organize)\b/i;
const numberToken = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";
const topCountPattern = new RegExp(
  `\\b(?:top|best|first)\\s*(${numberToken})\\b`,
  "i",
);
const countCorrectionPattern = new RegExp(
  `\\b(?:make (?:it|that|the count)|change (?:(?:it|that|the count) )?to|set (?:(?:it|that|the count) )?to|reduce (?:(?:it|the count) )?to|limit (?:(?:it|the count) )?to|go with|just do|only do|pick|choose|select|use|take|keep|schedule)\\s+(?:the\\s+)?(?:(?:first|top|best|available|only)\\s+)?(${numberToken})(?!\\s*(?::|a\\.?m\\.?|p\\.?m\\.?))\\b`,
  "i",
);
const numberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const availableCandidateOfferPattern =
  /would you like me to schedule\s+(?:the\s+)?\d+\s+available candidate|schedule\s+(?:the\s+)?\d+\s+available candidate[\s\S]{0,100}(?:wait|evaluations?)/i;
const positiveApprovalPattern =
  /\b(?:yes|yeah|yep|sure|okay|ok|please do|go ahead|proceed|do it|do so|use (?:the )?available (?:candidates?|ones)|go with (?:the )?available (?:candidates?|ones)|(?:the )?available (?:ones|candidates?) (?:are|is) (?:fine|okay|ok|good)|(?:those|these) (?:two|three|ones|candidates?) (?:are|look) (?:fine|good|okay|ok)|(?:the )?(?:two|three|ones) (?:are|is) (?:fine|okay|ok|good)|do (?:the )?(?:available|two|three|ones|candidates?)|schedule (?:the )?(?:available|two|three|ones|candidates?)|go with (?:those|these|them|(?:the )?(?:available|one|two|three|ones|candidates?)(?: you have| we have| you found)?)|use (?:those|these|them|(?:the )?(?:available|one|two|three|ones|candidates?)(?: you have| we have| you found)?)|schedule what(?:ever)?(?:'s| is) available|whatever is available|those are fine|these are fine|that works|works for me|that's fine|that is fine|sounds good|perfect)\b/i;
const countIsFinePattern =
  /\b(?:(?:the|those|these)\s+)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:is|are)\s+(?:fine|okay|ok|good)\b|\b(?:those|these)\s+(?:are|look)\s+(?:fine|good|okay|ok)\b/i;
const positiveScheduleActionPattern =
  /\b(?:schedule|book|arrange|do|use|go with)\b[\s\S]{0,70}\b(?:them|those|these|all|(?:the )?available (?:ones|candidates?)|(?:the )?(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+) (?:available )?(?:ones|candidates?)|candidates?|interviews?)\b/i;
const positiveSchedulingLanguage = (value: string) =>
  positiveApprovalPattern.test(value) ||
  positiveScheduleActionPattern.test(value) ||
  countIsFinePattern.test(value) ||
  new RegExp(countCorrectionPattern.source, "i").test(value);
const hardNegativeApprovalPattern =
  /\b(?:not yet|wait for|wait until|don't schedule|do not schedule|not schedule|hold off|cancel|wait for more evaluations)\b|^\s*(?:later|not now)\b/i;
const leadingNoPattern = /^\s*(?:no|nope|nah)\b/i;
const clockTimeDetailPattern =
  /\b(?:[01]?\d|2[0-3]):[0-5]\d\b|\b(?:0?[1-9]|1[0-2])(?::[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?)\b/i;
const calendarDateDetailPattern =
  /\b20\d{2}-\d{1,2}-\d{1,2}\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\b|\b(?:today|tomorrow|day after tomorrow|next\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b|\b(?:today|tomorrow|day after tomorrow)\b/i;

export function isTopBatchScheduleRequest(value: string): boolean {
  const schedulesSelectedPeople =
    /\b(schedule|book|arrange|set up|create|organize|fix|interview)\b[\s\S]{0,100}\b(?:them|those|the selected candidates?)\b/i.test(
      value,
    );
  const schedulesTopCandidateList =
    /\b(schedule|book|arrange|set up|create|organize|fix|interview)\b[\s\S]{0,100}\b(?:top|best|first)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:candidates?|applicants?|resumes?)\b/i.test(
      value,
    );
  const schedulesFirstCandidateList =
    /\b(?:first|top|best)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:candidates?|applicants?|resumes?)\b[\s\S]{0,100}\b(schedule|book|arrange|interview|create|organize|fix)\b/i.test(
      value,
    ) ||
    /\b(schedule|book|arrange|set up|create|organize|fix|interview)\b[\s\S]{0,100}\b(?:first|top|best)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:candidates?|applicants?|resumes?)\b/i.test(
      value,
    );
  return (
    (scheduleActionPattern.test(value) ||
      schedulesSelectedPeople ||
      schedulesTopCandidateList ||
      schedulesFirstCandidateList) &&
    topCountPattern.test(value) &&
    /\b(candidates?|applicants?|resumes?)\b/i.test(value)
  );
}

export function isTopCandidateRankingRequest(value: string): boolean {
  const hasTopCount = topCountPattern.test(value);
  const namesCandidateSet = /\b(candidates?|applicants?|resumes?)\b/i.test(
    value,
  );
  const rankingVerb =
    /\b(?:rank(?:ed|ing)?|shortlist(?:ed|ing)?|evaluat(?:e|ed|ing)|find|identify|select(?:ed|ing)?|pick(?:ed|ing)?|choose|show|list)\b/i.test(
      value,
    );
  return hasTopCount && namesCandidateSet && rankingVerb;
}

export function getRequestedCandidateCount(value: string): number | null {
  const correctionMatches = [
    ...value.matchAll(new RegExp(countCorrectionPattern.source, "gi")),
  ];
  const match =
    correctionMatches[correctionMatches.length - 1] ??
    value.match(topCountPattern);
  if (!match?.[1]) return null;
  const token = match[1].toLowerCase();
  const count = /^\d+$/.test(token) ? Number(token) : numberWords[token];
  return Number.isInteger(count) && count >= 0 ? count : null;
}

export function hasTopCandidateCount(value: string): boolean {
  return getRequestedCandidateCount(value) !== null;
}

export function hasScheduleRequest(value: string): boolean {
  return scheduleActionPattern.test(value);
}

export function isScheduleClarificationPrompt(value: string): boolean {
  return /date\s*(?:and|&)\s*time|what\s+(?:future\s+)?date|what\s+time|include\s+(?:ist|your timezone)|which\s+.{0,30}\b(job|role|candidate|applicant)\b|please provide.{0,100}\b(candidate|job|date|time)\b|would you like me to schedule.{0,80}(?:available candidate|interview)|shall\s+i\s+(?:go ahead and\s+)?(?:execute|schedule|create|book)|(?:go ahead and\s+)?execute\s+(?:the\s+)?(?:interview\s+)?scheduling|ready to complete.{0,100}schedule|confirm.{0,100}schedule|schedule.{0,100}confirm|i found.{0,100}i am creating.{0,100}interview|nothing has been scheduled|(?:jobId|candidateId|scheduledAt)\s*:[\s\S]{0,100}(?:invalid|undefined|required|expected string)|(?:processing|executing|working on)[\s\S]{0,120}\b(?:schedule|interviews?)\b|action is being executed[\s\S]{0,120}\b(?:schedule|interviews?)\b/i.test(
    value,
  );
}

export function isNegativeSchedulingApproval(value: string): boolean {
  const normalized = value.trim();
  const isCountCorrection = new RegExp(countCorrectionPattern.source, "i").test(
    normalized,
  );
  if (
    isCountCorrection ||
    positiveScheduleActionPattern.test(normalized) ||
    positiveApprovalPattern.test(normalized)
  )
    return false;
  if (hardNegativeApprovalPattern.test(normalized)) return true;
  if (
    leadingNoPattern.test(normalized) &&
    !positiveSchedulingLanguage(normalized.replace(leadingNoPattern, ""))
  )
    return true;
  return false;
}

export function isPositiveSchedulingApproval(value: string): boolean {
  const normalized = value.trim();
  if (!normalized || isNegativeSchedulingApproval(normalized)) return false;
  if (
    /^\s*(?:should|could|would|can|do)\b/i.test(normalized) &&
    /\?\s*$/.test(normalized)
  )
    return false;
  return positiveSchedulingLanguage(normalized);
}

export function hasAcceptedAvailableCandidateOffer(
  history: readonly SchedulingHistoryEntry[],
  currentMessage: string,
): boolean {
  let offerIndex = -1;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (
      entry?.role === "ASSISTANT" &&
      availableCandidateOfferPattern.test(entry.content)
    ) {
      offerIndex = index;
      break;
    }
  }
  if (offerIndex < 0) return false;

  let accepted = false;
  let explicitDecision = false;
  for (const entry of history.slice(offerIndex + 1)) {
    if (entry.role !== "USER") continue;
    if (isNegativeSchedulingApproval(entry.content)) {
      accepted = false;
      explicitDecision = true;
    } else if (isPositiveSchedulingApproval(entry.content)) {
      accepted = true;
      explicitDecision = true;
    } else if (!explicitDecision && hasDateOrTimeDetail(entry.content)) {
      accepted = true;
    }
  }

  if (isNegativeSchedulingApproval(currentMessage)) return false;
  if (isPositiveSchedulingApproval(currentMessage)) return true;
  if (!explicitDecision && hasDateOrTimeDetail(currentMessage)) return true;
  return accepted;
}

export function isSchedulingStatusCheck(message: string): boolean {
  return /\b(?:cannot|can't|can not|do not|don't|dont)\s+(?:see|find|view)\b[\s\S]{0,100}\binterviews?\b|\bno\s+interviews?\s+(?:are\s+)?(?:showing|visible|scheduled)\b|\binterviews?\s+(?:are|is)\s+not\s+(?:showing|visible|scheduled)\b|\bwhere\s+(?:are|is)\s+(?:the\s+)?interviews?\b|\b(?:did you|was it|were they)\s+(?:actually\s+)?scheduled\b|\b(?:is it|has it been|was it)\s+(?:actually\s+)?scheduled(?:\s+yet)?\b|\b(?:did|have)\s+you\s+(?:actually\s+)?(?:schedule|book|create)\s+(?:the\s+)?interview\b/i.test(
    message,
  );
}

export function hasCalendarDateDetail(value: string): boolean {
  return calendarDateDetailPattern.test(value);
}

export function hasClockTimeDetail(value: string): boolean {
  return clockTimeDetailPattern.test(value);
}

export function hasDateOrTimeDetail(value: string): boolean {
  return hasCalendarDateDetail(value) || hasClockTimeDetail(value);
}
