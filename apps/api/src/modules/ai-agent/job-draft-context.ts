export function isJobCreationRequest(value: string): boolean {
  if (
    /^\s*(?:how\s+(?:do|can|should|would)\s+(?:i|we|you)|what\s+is|explain\s+|tell\s+me\s+how\s+to)\b/i.test(
      value,
    )
  )
    return false;
  return (
    /\b(?:create|add|open|draft|set\s+up|make)\b[\s\S]{0,100}\b(?:job|role|opening|position|vacancy)\b(?!\s+description)/i.test(
      value,
    ) ||
    /\b(?:want|need|looking)\s+to\s+(?:hire|recruit|bring\s+on)\b/i.test(
      value,
    ) ||
    /\b(?:hire|recruit|bring\s+on)\s+(?:a|an|the)?\s*[a-z][a-z0-9 /&+.-]{1,90}/i.test(
      value,
    ) ||
    /\b(?:i|we)\s+(?:need|want)\s+(?:a|an|new)\s+.{2,80}?\s+(?:job|role|opening|position|vacancy)\b/i.test(
      value,
    ) ||
    /\b(?:i|we)\s+(?:need|want)\s+(?:a|an|new)?\s*(?:job|role|opening|position|vacancy)\b/i.test(
      value,
    ) ||
    /\b(?:we are|we're|i am|i'm)\s+hiring\s+(?:for\s+)?/i.test(value) ||
    /\b(?:we are|we're|i am|i'm)\s+(?:looking for|seeking)\s+(?:a|an)?\s*[a-z][a-z0-9 /&+.-]{1,90}/i.test(
      value,
    ) ||
    /\b(?:post|publish)\s+(?:a|an|new)?\s*(?:job|role|opening|vacancy)\b/i.test(
      value,
    ) ||
    /\b(?:new|another)\s+(?:job|role|opening|position|vacancy)\s*(?:posting|post)?\b/i.test(
      value,
    ) ||
    /\b(?:create|add|make|draft)\s+(?:me\s+)?[a-z][a-z0-9 /&+.-]{1,90}\s+(?:job|role|opening|position|vacancy)\b/i.test(
      value,
    ) ||
    /\b(?:i|we)\s+(?:could|would)\s+like\s+to\s+(?:create|open|add|hire|recruit)\b/i.test(
      value,
    )
  );
}

export function extractJobTitle(value: string): string {
  if (
    /^\s*(?:how\s+(?:do|can|should|would)\s+(?:i|we|you)|what\s+is|explain\s+|tell\s+me\s+how\s+to)\b/i.test(
      value,
    )
  )
    return "";
  const patterns = [
    /\b(?:create|add|open|draft|set\s+up|make)\s+(?:me\s+)?(?:(?:a|an|the|new)\s+)*(?:job|role|opening|position|vacancy)\s+with\s+(?:the\s+)?title\s+(?:of\s+)?(.+)$/i,
    /\b(?:create|add|open|draft|set\s+up|make)\s+(?:me\s+)?(?:(?:a|an|the|new)\s+)*(?:job|role|opening|position|vacancy)\s+(?:whose\s+title\s+is|titled|called|named)\s+(.+)$/i,
    /\b(?:create|add|open|draft|set\s+up|make|post|publish)\s+(?:me\s+)?(?:(?:a|an|the|new)\s+)*(?:job|role|opening|position|vacancy)\s+(?:post|posting)\s+(?:for|as)\s+(.+)$/i,
    /\b(?:create|add|open|draft|set\s+up|make|post|publish)\s+(?:me\s+)?(?:(?:a|an|the|new)\s+)*(?:job|role|opening|position|vacancy)\s+(?:in|at)\s+.{2,70}?\s+(?:for|as)\s+(.+)$/i,
    /\b(?:create|add|open|draft|set\s+up|make|post|publish)\s+(?:me\s+)?(?:(?:a|an|the|new)\s+)*(?:job|role|opening|position|vacancy)(?:\s+(?:post|posting))?(?:\s+(?:for|as|called|named|titled|of))?\s*[:=-]?\s*(.*)$/i,
    /\b(?:create|add|make|draft)\s+(?:me\s+)?(?:(?:a|an|the|new)\s+)?(.{2,100}?)\s+(?:job|role|opening|position|vacancy)\b/i,
    /\b(?:we are|we're|i am|i'm)\s+hiring\s+(?:for\s+)?(?:a|an)?\s*(.*)$/i,
    /\b(?:we are|we're|i am|i'm)\s+(?:looking for|seeking)\s+(?:a|an)?\s*(.*)$/i,
    /\b(?:want|need|looking)\s+to\s+(?:hire|recruit|bring\s+on)\s+(?:a|an)?\s*(.*)$/i,
    /\b(?:hire|recruit|bring\s+on)\s+(?:a|an|the)?\s*(.*)$/i,
    /\b(?:i|we)\s+(?:need|want)\s+(?:a|an|new)?\s*(?:job|role|opening|position|vacancy)(?:\s+(?:for|as|called|named|titled))?\s*[:=-]?\s*(.*)$/i,
    /\b(?:i|we)\s+(?:need|want)\s+(?:a|an|new)?\s*(.{2,100}?)\s+(?:job|role|opening|position|vacancy)\b/i,
  ];
  let title = "";
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1]?.trim()) {
      title = match[1].trim();
      break;
    }
  }
  title = title.replace(
    /\b(?:who\s+will|that\s+will|responsible\s+for|role\s+involves|description|responsibilities|role details|job details|location|based in|located in|experience|salary|skills|required skills)\b[\s\S]*$/i,
    "",
  );
  title = title.replace(
    /\s+(?:in|at|based\s+in|located\s+in)\s+[a-z][a-z .'-]*$/i,
    "",
  );
  title = title.replace(
    /\s+(?:full[ -]?time|part[ -]?time|remote|hybrid|internship|intern|contract)\b[\s\S]*$/i,
    "",
  );
  title = title.replace(/\s+(?:with|requiring)\s+\d+\+?\s+years?[\s\S]*$/i, "");
  title = title.replace(/^\d+\s+/, "");
  title = title.split(/[,;|\n.]/)[0] ?? "";
  title = title
    .replace(/\b\d+\s*(?:-|to)\s*\d+\s+years?\b[\s\S]*$/i, "")
    .replace(/\b\d+\+?\s+years?\b[\s\S]*$/i, "");
  title = title.replace(/^(?:post|posting|description)\s*$/i, "");
  return title
    .replace(/^[\s:,-]+|[\s:,.!?-]+$/g, "")
    .replace(/^(?:a|an|the|new)\s+/i, "")
    .trim()
    .slice(0, 180);
}

export function extractFollowUpJobTitle(value: string): string {
  let title = value
    .trim()
    .replace(/^(?:job\s+)?title\s*(?:is|:|=)\s*/i, "")
    .replace(
      /^(?:it is|it's|we need|we want|looking for|the role is|the position is|a role for|role:|position:)\s*/i,
      "",
    )
    .replace(/^(?:a|an|the|new)\s+/i, "");
  title = title.split(/[,;|\n]/)[0] ?? "";
  title = title.replace(
    /\s+(?:in|at|based in|located in)\s+[a-z][a-z .'-]*$/i,
    "",
  );
  title = title.replace(
    /\s+(?:with|requiring|experience|salary|skills?)\b[\s\S]*$/i,
    "",
  );
  return title
    .replace(/^[\s:,-]+|[\s:,.!?-]+$/g, "")
    .trim()
    .slice(0, 180);
}

export function isJobTitlePrompt(value: string): boolean {
  return /(?:what\s+(?:is\s+)?(?:the\s+)?(?:job\s+)?title|which\s+role|what\s+role\s+should|tell\s+me\s+the\s+role)/i.test(
    value,
  );
}

export function isJobDraftDetailsPrompt(value: string): boolean {
  return /(?:anything(?:\s+(?:else|more))?\s+(?:(?:you(?:'d| would)?|you want to)\s+)?(?:like\s+to\s+add|want\s+to\s+add|to\s+add|include)|anything\s+(?:else|more)\s+(?:to\s+)?include|what\s+else\s+(?:should\s+i\s+include|would\s+you\s+like\s+to\s+add)|would\s+you\s+like\s+to\s+add|additional\s+details|responsibilit|role\s+details|job\s+description|please\s+share.*(?:skills|details)|send.*(?:description|details))/i.test(
    value,
  );
}

export function isNoMoreJobDetails(value: string): boolean {
  const text = value
    .toLowerCase()
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ");
  return (
    /^(?:no|nope|no thanks|nothing|nothing else(?: to add)?|nothing more|nothing to add|no more|no additional details|no extra details|that's all|that is all|that's it|thats it|that's enough|that is enough|all good|all set|just use defaults|use defaults|proceed|generate it|create it|go ahead|do it|make it|draft it|that's everything|that is everything)(?: please)?$/i.test(
      text,
    ) ||
    /^(?:that's all|that is all|nothing else|nothing more)[, ]+(?:go ahead|proceed|generate it|create it|use defaults)$/i.test(
      text,
    ) ||
    /^(?:no|nothing|none)[, ]+(?:that's all|that is all|nothing else|go ahead|proceed|generate it|create it|use defaults)$/i.test(
      text,
    ) ||
    /^(?:yes|yeah|yep|sure|okay|ok|go ahead)(?:[, ]+please)?[, ]+(?:(?:and\s+)?(?:generate|create|draft|prepare)(?:\s+(?:it|the draft|the job post))?|use defaults)$/i.test(
      text,
    )
  );
}

export function isSimpleYes(value: string): boolean {
  return /^(?:yes|yeah|yep|sure|okay|ok|yup)(?: please)?[.!]?$/i.test(
    value.trim(),
  );
}

export function extractJobTitleFromTitleFollowUpHistory(
  history: Array<{ role: "USER" | "ASSISTANT"; content: string }>,
  startIndex: number,
): string {
  let awaitingTitle = false;
  for (const entry of history.slice(Math.max(0, startIndex))) {
    if (entry.role === "ASSISTANT" && isJobTitlePrompt(entry.content)) {
      awaitingTitle = true;
      continue;
    }
    if (entry.role === "USER" && awaitingTitle) {
      const title = extractFollowUpJobTitle(entry.content);
      if (title.length >= 2) return title;
      awaitingTitle = false;
    }
  }
  return "";
}

export function isJobDraftControlReply(value: string): boolean {
  const text = value.trim();
  return (
    isNoMoreJobDetails(text) ||
    isSimpleYes(text) ||
    /^(?:maybe|not sure|i am not sure|i'm not sure|not now|later|cancel|skip|wait)[.! ]*$/i.test(
      text,
    )
  );
}

export function filterJobDraftSourceMessages(messages: string[]): string[] {
  return messages.filter((message) => !isJobDraftControlReply(message));
}

export function inferJobDepartment(title: string): string | undefined {
  if (
    /\b(software|developer|engineer|java|backend|back-end|frontend|front-end|full.?stack|devops|cloud|qa|test automation|mobile|data engineer|security engineer)\b/i.test(
      title,
    )
  )
    return "Engineering";
  if (
    /\b(data scientist|data analyst|business intelligence|machine learning|analytics)\b/i.test(
      title,
    )
  )
    return "Data & Analytics";
  if (/\b(designer|ux|ui|graphic|product design)\b/i.test(title))
    return "Design";
  if (/\b(product manager|product owner)\b/i.test(title)) return "Product";
  if (/\b(marketing|seo|content|brand|social media)\b/i.test(title))
    return "Marketing";
  if (/\b(sales|account executive|business development)\b/i.test(title))
    return "Sales";
  if (/\b(accountant|finance|payroll|auditor)\b/i.test(title)) return "Finance";
  if (/\b(recruiter|talent acquisition|hr|human resources)\b/i.test(title))
    return "Human Resources";
  return undefined;
}

export function normalizeCommonJobTitleTypos(value: string): string {
  const fixes: Array<[RegExp, string]> = [
    [/\bfull\s+stackk?\b/gi, "Full Stack"],
    [/\bdveloper\b/gi, "Developer"],
    [/\bdevelper\b/gi, "Developer"],
    [/\bsoftwre\b/gi, "Software"],
    [/\bengineer\b/gi, "Engineer"],
    [/\bjava\b/gi, "Java"],
  ];
  let title = value.trim();
  for (const [pattern, replacement] of fixes)
    title = title.replace(pattern, replacement);
  return title
    .replace(/\s+/g, " ")
    .split(" ")
    .map((part) => {
      if (/^(?:java|sql|api|ui|ux|qa|aws|gcp|ios|ai|ml|devops)$/i.test(part))
        return part.toUpperCase() === "JAVA" ? "Java" : part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(" ");
}
