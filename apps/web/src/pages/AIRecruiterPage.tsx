import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Send,
  Mic,
  Square,
  Plus,
  Copy,
  CheckCircle2,
  Pencil,
  RefreshCw,
  MessageSquare,
  Paperclip,
} from "lucide-react";
import { api } from "@/lib/api";

type PendingAction = {
  needConfirmation: true;
  action: string;
  data: Record<string, unknown>;
  confirmationToken: string;
  expiresAt: string;
  completed?: boolean;
  researchSources?: Array<{ title: string; uri: string }>;
  researchUsed?: boolean;
};
type JobDraftEditForm = {
  title: string;
  description: string;
  department: string;
  location: string;
  employmentType: string;
  experienceMin: string;
  experienceMax: string;
  salaryMin: string;
  salaryMax: string;
  requiredSkills: string;
  preferredSkills: string;
  responsibilities: string;
  education: string;
  certifications: string;
};
type ToolResult = Record<string, unknown> | PendingAction;
type PlatformChoice = {
  id: string;
  name: string;
  url: string;
  recommended: boolean;
  reason: string;
};
type RankedCandidate = {
  id: string;
  fullName: string | null;
  score: number | null;
  stage: string;
  currentTitle: string | null;
  totalExperienceYears: number | null;
  skills: string[];
  evaluation: {
    matchedRequirements: string[];
    undocumentedRequirements: string[];
    verifyInInterview: string[];
    evidence: Array<{ claim: string; excerpt: string | null }>;
  } | null;
  resumes: Array<{
    id: string;
    fileName: string;
    status: string;
    score: number | null;
    downloadPath: string;
  }>;
};
type PendingResumeBatch = {
  id: string;
  status: string;
  totalFiles: number;
  processedFiles: number;
  failedFiles: number;
};
type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolResult[];
  mode?: string;
};
type LiveSpeechResult = ArrayLike<{ transcript: string }> & {
  isFinal: boolean;
};
type LiveSpeechEvent = { results: ArrayLike<LiveSpeechResult> };
type LiveSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: LiveSpeechEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type LiveSpeechWindow = Window & {
  SpeechRecognition?: new () => LiveSpeechRecognition;
  webkitSpeechRecognition?: new () => LiveSpeechRecognition;
};
const MIN_VOICE_NOTE_BYTES = 100;
const initialMessages: Message[] = [
  {
    id: "intro",
    role: "assistant",
    content:
      "I'm OTech's AI assistant. I can answer general questions, research the web when asked, and manage jobs, candidates, resumes, interviews, postings and recruitment analytics. Explicit interview scheduling is completed directly when all details are available; sensitive changes are reviewed before saving.",
  },
];
const isPendingAction = (
  value: ToolResult | undefined,
): value is PendingAction =>
  Boolean(
    value &&
    value.needConfirmation === true &&
    typeof value.confirmationToken === "string",
  );
const isLegacySchedulePreview = (
  value: ToolResult | undefined,
): value is PendingAction =>
  Boolean(
    value &&
    value.needConfirmation === true &&
    typeof value.confirmationToken === "string" &&
    (value.action === "schedule_interview" ||
      value.action === "schedule_interviews"),
  );
const isPostingDraft = (
  value: ToolResult,
): value is Record<string, unknown> & {
  platform: string;
  title: string;
  content: string;
  platformUrl: string | null;
  message: string;
  autoPublished: false;
} =>
  !isPendingAction(value) &&
  typeof value["platform"] === "string" &&
  typeof value["title"] === "string" &&
  typeof value["content"] === "string" &&
  "platformUrl" in value;
const isPlatformList = (
  value: ToolResult,
): value is Record<string, unknown> & { platforms: PlatformChoice[] } =>
  !isPendingAction(value) &&
  value["action"] === "recommend_posting_platforms" &&
  Array.isArray(value["platforms"]);
const isCandidateRanking = (
  value: ToolResult,
): value is Record<string, unknown> & {
  candidates: RankedCandidate[];
  scoringPreferences: Record<string, number>;
  pendingBatches?: PendingResumeBatch[];
} =>
  !isPendingAction(value) &&
  value["action"] === "rank_candidates" &&
  Array.isArray(value["candidates"]);
type ScheduledInterview = {
  id: string;
  scheduledAt: string;
  durationMin: number;
  candidate: { fullName: string | null };
  job: { title: string } | null;
};
const isScheduledInterviewsResult = (
  value: ToolResult,
): value is Record<string, unknown> & {
  action: "schedule_interviews";
  persisted: true;
  count: number;
  jobTitle: string;
  interviews: ScheduledInterview[];
} =>
  !isPendingAction(value) &&
  value["action"] === "schedule_interviews" &&
  value["persisted"] === true &&
  typeof value["count"] === "number" &&
  Array.isArray(value["interviews"]) &&
  value["interviews"].length === value["count"] &&
  value["interviews"].every((item) =>
    Boolean(
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>)["id"] === "string",
    ),
  );
const isScheduledInterviewResult = (
  value: ToolResult,
): value is Record<string, unknown> & {
  action: "schedule_interview";
  persisted: true;
  interview: ScheduledInterview;
} =>
  !isPendingAction(value) &&
  value["action"] === "schedule_interview" &&
  value["persisted"] === true &&
  Boolean(
    value["interview"] &&
    typeof value["interview"] === "object" &&
    typeof (value["interview"] as Record<string, unknown>)["id"] === "string",
  );

type RecruitmentAnalyticsResult = Record<string, unknown> & {
  action: "get_analytics";
  totalJobs: number;
  totalCandidates: number;
  totalResumes: number;
  activeJobs: number;
  shortlisted: number;
  interviews: number;
  selected: number;
  rejected: number;
  averageScore: number;
  timeToHire: number | null;
  candidatesByStage?: Array<{ stage: string; count: number }>;
  applicationsByMonth?: Array<{ month: string; count: number }>;
  frequentMatchedSkills?: Array<{ label: string; count: number }>;
  undocumentedRequirements?: Array<{ label: string; count: number }>;
};
type InterviewListResult = Record<string, unknown> & {
  action: "list_interviews";
  interviews: Array<{
    id: string;
    type: string;
    status: string;
    scheduledAt: string;
    durationMin: number;
    interviewer?: string | null;
    candidate: { fullName: string | null; email: string | null };
    job: { title: string } | null;
  }>;
};
type InterviewQuestionsResult = Record<string, unknown> & {
  action: "generate_interview";
  questions: Array<{
    category: string;
    question: string;
    hint?: string | null;
  }>;
  mode?: string;
};
const isAnalyticsResult = (
  value: ToolResult,
): value is RecruitmentAnalyticsResult =>
  !isPendingAction(value) &&
  value["action"] === "get_analytics" &&
  typeof value["totalJobs"] === "number" &&
  typeof value["totalCandidates"] === "number";
const isInterviewListResult = (
  value: ToolResult,
): value is InterviewListResult =>
  !isPendingAction(value) &&
  value["action"] === "list_interviews" &&
  Array.isArray(value["interviews"]);
const isInterviewQuestionsResult = (
  value: ToolResult,
): value is InterviewQuestionsResult =>
  !isPendingAction(value) &&
  value["action"] === "generate_interview" &&
  Array.isArray(value["questions"]) &&
  value["questions"].every((question) =>
    Boolean(
      question &&
      typeof question === "object" &&
      typeof (question as Record<string, unknown>)["question"] === "string",
    ),
  );

function readableToolValue(value: unknown): string {
  if (value == null || value === "") return "Not provided";
  if (Array.isArray(value))
    return value.map((item) => readableToolValue(item)).join(", ");
  if (typeof value === "object")
    return Object.entries(value as Record<string, unknown>)
      .map(
        ([key, item]) =>
          `${key.replace(/([A-Z])/g, " $1").replace(/^./, (character) => character.toUpperCase())}: ${readableToolValue(item)}`,
      )
      .join(" · ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function draftArrayText(value: unknown): string {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .join("\n")
    : "";
}

function parseDraftLines(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function parseOptionalDraftNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
}

function stripAssistantMarkdown(content: string): string {
  return content
    .replace(/```[a-zA-Z0-9_-]*\s*([\s\S]*?)```/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}[*+-]\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, "")
    .replace(/!\[([^\]]*)\]\((?:https?:\/\/[^)]+)\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*(.*?)\*\*/gs, "$1")
    .replace(/__(.*?)__/gs, "$1")
    .replace(/~~(.*?)~~/gs, "$1")
    .replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, "$1")
    .replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")

    .replace(/^[#*+_~`]+\s*/gm, "")
    .replace(/[ \t]+[#*_~`]+(?=\s|$)/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readableAssistantContent(content: string): string {
  const cleanedContent = stripAssistantMarkdown(content);
  const trimmed = cleanedContent
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  let candidate = trimmed;
  if (!candidate.startsWith("{") && !candidate.startsWith("[")) {
    const objectStart = candidate.indexOf("{");
    const arrayStart = candidate.indexOf("[");
    const start =
      objectStart < 0
        ? arrayStart
        : arrayStart < 0
          ? objectStart
          : Math.min(objectStart, arrayStart);
    if (start < 0) return cleanedContent;
    const open = candidate[start];
    const close = open === "{" ? "}" : "]";
    const end = candidate.lastIndexOf(close);
    if (end <= start) return cleanedContent;
    candidate = candidate.slice(start, end + 1);
  }
  try {
    const parsed: unknown = JSON.parse(candidate);
    if (Array.isArray(parsed)) {
      const questions = parsed.filter((item): item is Record<string, unknown> =>
        Boolean(
          item &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>)["question"] === "string",
        ),
      );
      if (questions.length)
        return questions
          .map((item, index) => `${index + 1}. ${String(item["question"])}`)
          .join("\n");
      return parsed.map((item) => readableToolValue(item)).join("\n");
    }
    if (parsed && typeof parsed === "object") {
      const record = parsed as Record<string, unknown>;
      if (
        record["action"] === "list_interviews" &&
        Array.isArray(record["interviews"])
      ) {
        const interviews = record["interviews"] as Array<
          Record<string, unknown>
        >;
        return interviews.length
          ? `Scheduled interviews\n${interviews
              .map((item) => {
                const candidate = item["candidate"] as
                  Record<string, unknown> | undefined;
                const job = item["job"] as
                  Record<string, unknown> | null | undefined;
                return `• ${String(candidate?.["fullName"] || "Candidate")} — ${String(job?.["title"] || "Role not linked")} — ${new Date(String(item["scheduledAt"])).toLocaleString()} — ${String(item["status"])}`;
              })
              .join("\n")}`
          : "There are no interviews scheduled in the workspace.";
      }
      if (Array.isArray(record["questions"])) {
        const questions = record["questions"].filter(
          (item): item is Record<string, unknown> =>
            Boolean(
              item &&
              typeof item === "object" &&
              typeof (item as Record<string, unknown>)["question"] === "string",
            ),
        );
        if (questions.length)
          return `Interview questions\n${questions.map((item, index) => `${index + 1}. ${String(item["question"])}${item["hint"] ? `\n   Interviewer guidance: ${String(item["hint"])}` : ""}`).join("\n")}`;
      }
      const metricKeys = [
        "totalJobs",
        "totalCandidates",
        "totalResumes",
        "activeJobs",
      ];
      if (metricKeys.some((key) => typeof record[key] === "number")) {
        const labels: Record<string, string> = {
          totalJobs: "Total jobs",
          activeJobs: "Active jobs",
          totalCandidates: "Candidates",
          totalResumes: "Resumes scored",
          shortlisted: "Shortlisted",
          interviews: "Interviews",
          selected: "Selected",
          rejected: "Rejected",
          averageScore: "Average match (%)",
          timeToHire: "Average time to hire (days)",
        };
        return Object.entries(record)
          .filter(
            ([key, value]) =>
              labels[key] && (typeof value === "number" || value === null),
          )
          .map(
            ([key, value]) =>
              `${labels[key]}: ${value == null ? "Not available" : value}`,
          )
          .join("\n");
      }
      return Object.entries(record)
        .map(
          ([key, value]) =>
            `${key.replace(/([A-Z])/g, " $1").replace(/^./, (character) => character.toUpperCase())}: ${readableToolValue(value)}`,
        )
        .join("\n");
    }
    return readableToolValue(parsed);
  } catch {
    return cleanedContent;
  }
}

function renderAssistantContent(content: string) {
  const parts = content.split(/(https?:\/\/[^\s<>]+)/g);
  return parts.map((part, index) => {
    if (!/^https?:\/\//i.test(part)) return part;
    const cleanUrl = part.replace(/[),.;!?]+$/, "");
    const trailing = part.slice(cleanUrl.length);
    return (
      <span key={`${index}-${cleanUrl}`}>
        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 break-all"
        >
          {cleanUrl}
        </a>
        {trailing}
      </span>
    );
  });
}

function buildVoiceReply(response: string, toolCalls: ToolResult[]): string {
  const tool = toolCalls[0];
  if (!tool || isPendingAction(tool)) return readableAssistantContent(response);
  if (isAnalyticsResult(tool)) {
    return [
      `Here is your recruitment overview. You have ${tool.totalJobs} total jobs, of which ${tool.activeJobs} are active.`,
      `${tool.totalCandidates} candidates and ${tool.totalResumes} scored resumes are in your workspace.`,
      `${tool.shortlisted} shortlisted, ${tool.interviews} interviews, ${tool.selected} selected and ${tool.rejected} rejected.`,
      `Your average match score is ${tool.averageScore} percent.`,
      tool.timeToHire == null
        ? ""
        : `Average time to hire is ${tool.timeToHire} days.`,
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (isInterviewQuestionsResult(tool)) {
    return `Here are ${tool.questions.length} interview questions. ${tool.questions.map((item, index) => `Question ${index + 1}: ${item.question}${item.hint ? ` Interviewer guidance: ${item.hint}` : ""}`).join(" ")}`;
  }
  if (isCandidateRanking(tool)) {
    const topCandidates = tool.candidates.slice(0, 5);
    return topCandidates.length
      ? `I found ${tool.candidates.length} evaluated candidates. The top results are ${topCandidates.map((candidate, index) => `${index + 1}, ${candidate.fullName || "Candidate name not available"}, with a ${candidate.score ?? "not scored"} percent match`).join("; ")}. Their evidence and resume downloads are available on screen.`
      : "There are no evaluated candidates for that job yet. Upload resumes and I can rank them using your saved scoring preferences.";
  }
  if (isPlatformList(tool)) {
    const recommended = tool.platforms
      .filter((platform) => platform.recommended)
      .map((platform) => platform.name);
    return recommended.length
      ? `The recommended posting platforms are ${recommended.join(", ")}. I have shown the reasons on screen.`
      : "I have checked the available posting channels. Please review the options shown on screen.";
  }
  return readableAssistantContent(response);
}

export default function AIRecruiterPage() {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState(
    () => sessionStorage.getItem("otech_ai_draft") ?? "",
  );
  const submittedMessageRef = useRef<string | null>(null);
  const pendingPlatformWindowRef = useRef<Window | null>(null);
  const restoredConversationIdRef = useRef<string | undefined>(
    sessionStorage.getItem("otech_ai_conversation_id") ?? undefined,
  );
  const [conversationId, setConversationId] = useState<string | undefined>(
    restoredConversationIdRef.current,
  );
  const [restoringConversation, setRestoringConversation] = useState(
    Boolean(restoredConversationIdRef.current),
  );
  const [voiceModeActive, setVoiceModeActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [editingMessage, setEditingMessage] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [jobDraftEdit, setJobDraftEdit] = useState<JobDraftEditForm | null>(
    null,
  );
  const [manualMode, setManualMode] = useState(false);
  const [uploadJobId, setUploadJobId] = useState("");
  const [autoRankBatch, setAutoRankBatch] = useState<{
    id: string;
    jobId: string;
    jobTitle: string;
  } | null>(null);
  const autoRankSubmittedRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jobSelectRef = useRef<HTMLSelectElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecognitionRef = useRef<LiveSpeechRecognition | null>(null);
  const voiceDraftBaseRef = useRef("");
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const preSpeechChunksRef = useRef<Blob[]>([]);
  const audioFrameRef = useRef<number | null>(null);
  const audioCaptureStartingRef = useRef(false);
  const audioCaptureIdRef = useRef(0);
  const discardCurrentRecordingRef = useRef(false);
  const speechDetectedRef = useRef(false);
  const voiceModeRef = useRef(false);
  const voiceSessionIdRef = useRef(0);
  const processingVoiceRef = useRef(false);
  const chatPendingRef = useRef(false);
  const queuedVoiceTranscriptRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const aiStatusQuery = useQuery<{
    aiStatus?: {
      configured?: boolean;
      model?: string;
      quotaManagedByProvider?: boolean;
    };
  }>({
    queryKey: ["profile", "ai-status"],
    queryFn: () =>
      api
        .get<{
          aiStatus?: {
            configured?: boolean;
            model?: string;
            quotaManagedByProvider?: boolean;
          };
        }>("/profile/me")
        .then((r) => r.data),
    staleTime: 60_000,
  });
  const historyQuery = useQuery<
    Array<{ id: string; title: string; preview: string; updatedAt: string }>
  >({
    queryKey: ["ai-conversations"],
    queryFn: () =>
      api
        .get<
          Array<{
            id: string;
            title: string;
            preview: string;
            updatedAt: string;
          }>
        >("/ai/conversations")
        .then((r) => r.data),
  });
  const jobsQuery = useQuery<{ jobs: Array<{ id: string; title: string }> }>({
    queryKey: ["jobs", "ai-upload"],
    queryFn: () =>
      api
        .get<{ jobs: Array<{ id: string; title: string }> }>(
          "/jobs?page=1&pageSize=100",
        )
        .then((r) => r.data),
  });
  const batchesQuery = useQuery<{
    batches: Array<{
      id: string;
      jobId: string | null;
      status: string;
      totalFiles: number;
      processedFiles: number;
      failedFiles: number;
    }>;
  }>({
    queryKey: ["resume-batches"],
    queryFn: () =>
      api
        .get<{
          batches: Array<{
            id: string;
            jobId: string | null;
            status: string;
            totalFiles: number;
            processedFiles: number;
            failedFiles: number;
          }>;
        }>("/resumes/batches")
        .then((r) => r.data),
    refetchInterval: autoRankBatch ? 2000 : false,
    enabled: Boolean(autoRankBatch),
  });
  useEffect(() => {
    if (!uploadJobId && jobsQuery.data?.jobs.length === 1)
      setUploadJobId(jobsQuery.data.jobs[0]!.id);
  }, [uploadJobId, jobsQuery.data]);
  useEffect(() => {
    if (conversationId)
      sessionStorage.setItem("otech_ai_conversation_id", conversationId);
    else sessionStorage.removeItem("otech_ai_conversation_id");
  }, [conversationId]);
  useEffect(() => {
    const savedId = restoredConversationIdRef.current;
    if (!savedId) return;
    let cancelled = false;
    api
      .get<{
        id: string;
        messages: Array<{
          id: string;
          role: "USER" | "ASSISTANT";
          content: string;
          structuredData?: ToolResult | null;
        }>;
      }>(`/ai/conversations/${savedId}`)
      .then((response) => {
        if (
          cancelled ||
          sessionStorage.getItem("otech_ai_conversation_id") !== savedId
        )
          return;
        setMessages(
          response.data.messages.map((message) => ({
            id: message.id,
            role: message.role === "USER" ? "user" : "assistant",
            content: message.content,
            toolCalls: message.structuredData ? [message.structuredData] : [],
          })),
        );
      })
      .catch(() => {
        if (cancelled) return;
        sessionStorage.removeItem("otech_ai_conversation_id");
        setConversationId(undefined);
      })
      .finally(() => {
        if (!cancelled) setRestoringConversation(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function downloadResumeFile(filePath: string, fileName: string) {
    const response = await api.get<Blob>(filePath);
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function openPostingPlatform(url: string) {
    const opened = window.open(url, "_blank");
    if (!opened)
      setVoiceError(
        "Your browser blocked the platform tab. Allow pop-ups for OTech, then click Open platform again.",
      );
    else opened.opener = null;
  }

  const stopAudioMonitoring = useCallback(() => {
    if (audioFrameRef.current !== null)
      cancelAnimationFrame(audioFrameRef.current);
    audioFrameRef.current = null;
  }, []);

  const releaseMicrophoneStream = useCallback(() => {
    stopAudioMonitoring();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }, [stopAudioMonitoring]);

  const releaseAudioResources = useCallback(() => {
    releaseMicrophoneStream();
    const audioContext = audioContextRef.current;
    audioContextRef.current = null;
    if (audioContext && audioContext.state !== "closed")
      void audioContext.close().catch(() => undefined);
  }, [releaseMicrophoneStream]);

  function stopVoiceMode() {
    voiceModeRef.current = false;
    voiceSessionIdRef.current += 1;
    processingVoiceRef.current = false;
    queuedVoiceTranscriptRef.current = null;
    discardCurrentRecordingRef.current = true;
    audioCaptureStartingRef.current = false;
    audioCaptureIdRef.current += 1;
    speechDetectedRef.current = false;
    stopAudioMonitoring();
    const recognition = speechRecognitionRef.current;
    speechRecognitionRef.current = null;
    try {
      recognition?.abort();
    } catch {
      void 0;
    }
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        void 0;
      }
    }
    audioChunksRef.current = [];
    preSpeechChunksRef.current = [];
    releaseAudioResources();
    window.speechSynthesis?.cancel();
    setVoiceModeActive(false);
    setListening(false);
    setSpeaking(false);
    setTranscribingVoice(false);
  }

  function stopRecordingAndSend() {
    const recorder = mediaRecorderRef.current;
    if (
      !voiceModeRef.current ||
      !recorder ||
      recorder.state === "inactive" ||
      processingVoiceRef.current
    )
      return;
    processingVoiceRef.current = true;
    discardCurrentRecordingRef.current = false;
    setListening(false);
    setVoiceError("Sending your recording…");
    const recognition = speechRecognitionRef.current;
    speechRecognitionRef.current = null;
    try {
      recognition?.stop();
    } catch {
      void 0;
    }
    try {
      recorder.stop();
    } catch {
      mediaRecorderRef.current = null;
      processingVoiceRef.current = false;
      releaseAudioResources();
      setVoiceError(
        "Could not finish the voice recording. Please start recording again.",
      );
      void startAudioCapture();
    }
  }

  async function sendRecordedVoiceNote(
    blob: Blob,
    mimeType: string,
    sessionId: number,
  ) {
    if (
      !voiceModeRef.current ||
      voiceSessionIdRef.current !== sessionId ||
      !processingVoiceRef.current
    )
      return;
    if (blob.size < MIN_VOICE_NOTE_BYTES) {
      processingVoiceRef.current = false;
      setVoiceError(
        "The recording was too short. Speak into the microphone, then click Stop & Send.",
      );
      void startAudioCapture();
      return;
    }

    try {
      setTranscribingVoice(true);
      const normalizedMimeType =
        mimeType.toLowerCase().split(";")[0] || "audio/webm";
      const extension = normalizedMimeType.includes("mp4")
        ? "m4a"
        : normalizedMimeType.includes("ogg")
          ? "ogg"
          : normalizedMimeType.includes("wav")
            ? "wav"
            : normalizedMimeType.includes("mpeg")
              ? "mp3"
              : "webm";
      const file = new File([blob], `otech-voice-note.${extension}`, {
        type: normalizedMimeType,
      });
      const body = new FormData();
      body.append("audio", file);
      const response = await api.upload<{ transcript: string }>(
        "/ai/transcribe-audio",
        body,
      );
      if (!voiceModeRef.current || voiceSessionIdRef.current !== sessionId)
        return;
      setTranscribingVoice(false);
      const transcript = response.data.transcript.trim();
      if (!transcript)
        throw new Error("No speech was detected. Please try again.");
      const fullTranscript = [voiceDraftBaseRef.current, transcript]
        .filter(Boolean)
        .join(" ");
      voiceDraftBaseRef.current = "";
      setInput(fullTranscript);
      setVoiceError("");
      submit(fullTranscript, false, true);
    } catch (error) {
      if (!voiceModeRef.current || voiceSessionIdRef.current !== sessionId)
        return;
      setTranscribingVoice(false);
      processingVoiceRef.current = false;
      const message =
        error instanceof Error
          ? error.message
          : "Voice transcription failed. Please try again.";
      setVoiceError(message);
      window.setTimeout(() => {
        if (voiceModeRef.current && !processingVoiceRef.current)
          void startAudioCapture();
      }, 800);
    }
  }

  async function startAudioCapture() {
    if (
      !voiceModeRef.current ||
      processingVoiceRef.current ||
      audioCaptureStartingRef.current ||
      mediaRecorderRef.current
    )
      return;
    if (
      typeof navigator.mediaDevices?.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "Audio recording is not supported in this browser. Use the latest Chrome or Edge over HTTPS (or localhost).",
      );
      stopVoiceMode();
      return;
    }

    audioCaptureStartingRef.current = true;
    const captureId = ++audioCaptureIdRef.current;
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (
        !voiceModeRef.current ||
        processingVoiceRef.current ||
        captureId !== audioCaptureIdRef.current
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) ??
        "";
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      const sessionId = voiceSessionIdRef.current;
      audioChunksRef.current = [];
      preSpeechChunksRef.current = [];
      discardCurrentRecordingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (!voiceModeRef.current) return;
        try {
          speechRecognitionRef.current?.abort();
        } catch {
          void 0;
        }
        speechRecognitionRef.current = null;
        discardCurrentRecordingRef.current = true;
        processingVoiceRef.current = false;
        setListening(false);
        setVoiceError(
          "The microphone recording was interrupted. OTech is restarting the microphone.",
        );
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            releaseAudioResources();
          }
        }
      };
      recorder.onstop = () => {
        if (mediaRecorderRef.current !== recorder) {
          stream?.getTracks().forEach((track) => track.stop());
          return;
        }
        mediaRecorderRef.current = null;
        const recordedBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        audioChunksRef.current = [];
        preSpeechChunksRef.current = [];
        const shouldDiscard = discardCurrentRecordingRef.current;
        discardCurrentRecordingRef.current = false;
        releaseAudioResources();
        if (shouldDiscard) {
          if (
            voiceModeRef.current &&
            !processingVoiceRef.current &&
            sessionId === voiceSessionIdRef.current
          ) {
            window.setTimeout(() => {
              if (voiceModeRef.current && !processingVoiceRef.current)
                void startAudioCapture();
            }, 250);
          }
          return;
        }
        if (
          !voiceModeRef.current ||
          !processingVoiceRef.current ||
          sessionId !== voiceSessionIdRef.current
        )
          return;
        void sendRecordedVoiceNote(
          recordedBlob,
          recorder.mimeType || mimeType || "audio/webm",
          sessionId,
        );
      };
      mediaRecorderRef.current = recorder;
      recorder.start(500);
      const speechWindow = window as LiveSpeechWindow;
      const SpeechRecognitionConstructor =
        speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
      if (SpeechRecognitionConstructor) {
        try {
          const recognition = new SpeechRecognitionConstructor();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = "en-IN";
          recognition.onresult = (event) => {
            if (
              !voiceModeRef.current ||
              processingVoiceRef.current ||
              sessionId !== voiceSessionIdRef.current
            )
              return;
            const liveWords = Array.from(
              { length: event.results.length },
              (_, index) => event.results[index]?.[0]?.transcript ?? "",
            )
              .join(" ")
              .trim();
            if (liveWords) {
              const base = voiceDraftBaseRef.current;
              setInput(`${base}${base ? " " : ""}${liveWords}`);
            }
          };
          recognition.onerror = () => {};
          recognition.start();
          speechRecognitionRef.current = recognition;
        } catch {
          speechRecognitionRef.current = null;
        }
      }
      setListening(true);
      setVoiceError("");
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (captureId !== audioCaptureIdRef.current) return;
      mediaStreamRef.current = null;
      if (voiceModeRef.current) {
        const message =
          error instanceof Error && error.name === "NotAllowedError"
            ? "Microphone permission is blocked. Allow microphone access for this site and start voice mode again."
            : error instanceof Error && error.name === "NotFoundError"
              ? "No microphone was found. Connect a microphone and try again."
              : error instanceof Error
                ? error.message
                : "Could not start microphone recording.";
        setVoiceError(message);
        stopVoiceMode();
      }
    } finally {
      if (captureId === audioCaptureIdRef.current)
        audioCaptureStartingRef.current = false;
    }
  }

  function speakResponse(text: string) {
    if (!voiceModeRef.current) return;
    let resumed = false;
    let resumeTimeout: number | undefined;
    const resumeRecording = () => {
      if (resumed) return;
      resumed = true;
      if (resumeTimeout !== undefined) window.clearTimeout(resumeTimeout);
      setSpeaking(false);
      if (!voiceModeRef.current) return;
      processingVoiceRef.current = false;
      const queuedTranscript = queuedVoiceTranscriptRef.current;
      if (queuedTranscript) {
        queuedVoiceTranscriptRef.current = null;
        window.setTimeout(() => submit(queuedTranscript, false, true), 0);
        return;
      }
      void startAudioCapture();
    };
    const speechSynthesis = window.speechSynthesis;
    if (!speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      resumeRecording();
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = resumeRecording;
    utterance.onerror = resumeRecording;
    resumeTimeout = window.setTimeout(
      resumeRecording,
      Math.max(12000, Math.min(60000, text.length * 90)),
    );
    speechSynthesis.speak(utterance);
  }

  const resumeUpload = useMutation({
    mutationFn: ({ files, jobId }: { files: File[]; jobId: string }) => {
      if (!jobId)
        throw new Error(
          "Choose the job these resumes should be evaluated against.",
        );
      const body = new FormData();
      body.append("jobId", jobId);
      Array.from(files).forEach((file) => body.append("files", file));
      return api
        .upload<{ id: string; totalFiles: number }>(
          "/resumes/upload-batch",
          body,
        )
        .then((r) => r.data);
    },
    onSuccess: async (batch, variables) => {
      const jobTitle =
        jobsQuery.data?.jobs.find((job) => job.id === variables.jobId)?.title ??
        "the selected job";
      autoRankSubmittedRef.current = null;
      setAutoRankBatch({ id: batch.id, jobId: variables.jobId, jobTitle });
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Resume batch ${batch.id} was queued for ${batch.totalFiles} file(s) against ${jobTitle}. I will automatically rank the successfully processed candidates using your saved scoring preferences when the batch finishes.`,
        },
      ]);
      await queryClient.invalidateQueries({ queryKey: ["resume-batches"] });
      setVoiceError("");
    },
    onError: (error) =>
      setVoiceError(
        error instanceof Error ? error.message : "Resume upload failed.",
      ),
  });

  const chatMutation = useMutation({
    mutationFn: (message: string) =>
      api
        .post<{
          conversationId: string;
          response: string;
          toolCalls: ToolResult[];
          mode: string;
        }>("/ai/chat", {
          message,
          ...(conversationId ? { sessionId: conversationId } : {}),
        })
        .then((r) => r.data),
    onSuccess: async (response) => {
      chatPendingRef.current = false;
      setConversationId(response.conversationId);
      setManualMode(response.mode === "manual");
      const sentMessage = submittedMessageRef.current;
      setInput((current) => (current === sentMessage ? "" : current));
      submittedMessageRef.current = null;
      const postingDraft = response.toolCalls.find(isPostingDraft);
      const reservedWindow = pendingPlatformWindowRef.current;
      pendingPlatformWindowRef.current = null;
      if (reservedWindow) {
        if (postingDraft?.platformUrl) {
          reservedWindow.opener = null;
          reservedWindow.location.href = postingDraft.platformUrl;
        } else reservedWindow.close();
      }
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: response.response,
          toolCalls: response.toolCalls,
          mode: response.mode,
        },
      ]);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      const interviewsWereSaved = response.toolCalls.some(
        (tool) =>
          !isPendingAction(tool) &&
          tool["persisted"] === true &&
          (tool["action"] === "schedule_interview"
            ? Boolean(
                tool["interview"] &&
                typeof tool["interview"] === "object" &&
                typeof (tool["interview"] as Record<string, unknown>)["id"] ===
                  "string",
              )
            : tool["action"] === "schedule_interviews" &&
              Array.isArray(tool["interviews"]) &&
              tool["interviews"].length > 0 &&
              tool["interviews"].every((item) =>
                Boolean(
                  item &&
                  typeof item === "object" &&
                  typeof (item as Record<string, unknown>)["id"] === "string",
                ),
              )),
      );
      if (interviewsWereSaved) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["interviews"] }),
          queryClient.invalidateQueries({ queryKey: ["candidates"] }),
          queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] }),
          queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        ]);
      }
      if (voiceModeRef.current)
        speakResponse(buildVoiceReply(response.response, response.toolCalls));
    },
    onError: (error) => {
      chatPendingRef.current = false;
      pendingPlatformWindowRef.current?.close();
      pendingPlatformWindowRef.current = null;
      const message =
        error instanceof Error
          ? error.message
          : "The assistant could not process that request. Please retry.";
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "assistant", content: message },
      ]);
      submittedMessageRef.current = null;
      if (voiceModeRef.current) speakResponse(message);
    },
  });

  const chatIsPending = chatMutation.isPending;
  const sendChat = chatMutation.mutate;

  const confirmMutation = useMutation({
    mutationFn: (token: string) =>
      api
        .post<{ ok: true; action: string; result: unknown }>("/ai/confirm", {
          token,
        })
        .then((r) => ({ ...r.data, confirmationToken: token })),
    onSuccess: (result) => {
      setMessages((current) =>
        current.map((message) => ({
          ...message,
          toolCalls: message.toolCalls?.map((tool) =>
            isPendingAction(tool) &&
            tool.confirmationToken === result.confirmationToken
              ? { ...tool, completed: true }
              : tool,
          ),
        })),
      );
      const confirmedCount =
        result.action === "schedule_interviews" &&
        result.result &&
        typeof result.result === "object" &&
        "count" in result.result
          ? Number((result.result as Record<string, unknown>).count)
          : null;
      const savedJob =
        result.result && typeof result.result === "object"
          ? (result.result as Record<string, unknown>)
          : null;
      const confirmationMessage =
        result.action === "create_job"
          ? `Saved “${String(savedJob?.["title"] ?? "your job post")}” as a DRAFT in OTech. It has not been published to an external job board.`
          : confirmedCount !== null && Number.isFinite(confirmedCount)
            ? `Confirmed: OTech created ${confirmedCount} interview records. You can review all of them in the Interviews section.`
            : `Confirmed: ${result.action.replace(/_/g, " ")} has been applied. You can review the updated record in the relevant workspace page.`;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: confirmationMessage,
        },
      ]);
      void queryClient.invalidateQueries();
    },
  });

  useEffect(() => {
    if (!autoRankBatch || chatIsPending) return;
    const batch = batchesQuery.data?.batches.find(
      (item) => item.id === autoRankBatch.id,
    );
    if (
      !batch ||
      ["QUEUED", "PROCESSING"].includes(batch.status) ||
      autoRankSubmittedRef.current === batch.id
    )
      return;
    autoRankSubmittedRef.current = batch.id;
    setAutoRankBatch(null);
    if (batch.status === "FAILED") {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `The uploaded resume batch for ${autoRankBatch.jobTitle} finished with no successfully processed files. Check Resume Intelligence for the extraction errors, then retry the failed files.`,
        },
      ]);
      return;
    }
    const request = `Rank and show the top candidates from the exact resume batch ${autoRankBatch.id} I just uploaded for ${autoRankBatch.jobTitle}, using my saved scoring preferences. ${batch.failedFiles > 0 ? `${batch.failedFiles} file(s) failed processing; rank the successfully processed resumes only.` : "Include the candidate scores, evidence and original resume download links."}`;
    submittedMessageRef.current = request;
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: request },
    ]);
    sendChat(request);
  }, [autoRankBatch, batchesQuery.data, chatIsPending, sendChat]);

  useEffect(() => {
    setVoiceSupported(
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
        typeof MediaRecorder !== "undefined",
    );
    return () => {
      voiceModeRef.current = false;
      processingVoiceRef.current = false;
      try {
        speechRecognitionRef.current?.abort();
      } catch {
        void 0;
      }
      speechRecognitionRef.current = null;
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        void 0;
      }
      mediaRecorderRef.current = null;
      releaseAudioResources();
      window.speechSynthesis?.cancel();
      pendingPlatformWindowRef.current?.close();
      pendingPlatformWindowRef.current = null;
    };
  }, [releaseAudioResources]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, editingMessage]);
  useEffect(() => {
    if (input) sessionStorage.setItem("otech_ai_draft", input);
    else sessionStorage.removeItem("otech_ai_draft");
  }, [input]);

  const submit = (text = input, allowPopup = true, fromVoice = false) => {
    const message = text.trim();
    if (!message) return;
    if (chatPendingRef.current) {
      if (fromVoice) {
        queuedVoiceTranscriptRef.current = message;
        setInput(message);
      }
      return;
    }
    if (
      allowPopup &&
      /\b(post|publish|put it on|share it on)\b/i.test(message)
    ) {
      const platformMatch = message.match(
        /\b(linkedin|naukri|indeed|wellfound|internshala)\b/i,
      );
      if (platformMatch)
        pendingPlatformWindowRef.current = window.open("about:blank", "_blank");
    }
    if (voiceModeRef.current && !processingVoiceRef.current) {
      processingVoiceRef.current = true;
      discardCurrentRecordingRef.current = true;
      stopAudioMonitoring();
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          releaseAudioResources();
        }
      }
      setListening(false);
    }
    chatPendingRef.current = true;
    submittedMessageRef.current = message;
    setInput((current) => (current.trim() === message ? "" : current));
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: message },
    ]);
    chatMutation.mutate(message);
  };

  const startVoice = () => {
    if (voiceModeRef.current) {
      stopVoiceMode();
      return;
    }
    if (
      typeof navigator.mediaDevices?.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "Audio recording requires a supported browser and microphone permission. Use the latest Chrome or Edge over HTTPS (or localhost).",
      );
      return;
    }
    voiceSessionIdRef.current += 1;
    voiceDraftBaseRef.current = input.trim();
    voiceModeRef.current = true;
    processingVoiceRef.current = false;
    discardCurrentRecordingRef.current = false;
    speechDetectedRef.current = false;
    setVoiceModeActive(true);
    setVoiceError("");
    window.speechSynthesis?.cancel();
    void startAudioCapture();
  };

  const handleAttachClick = () => {
    setVoiceError("");
    if (!uploadJobId) {
      const jobs = jobsQuery.data?.jobs ?? [];
      if (jobs.length === 1) {
        setUploadJobId(jobs[0]!.id);
        fileInputRef.current?.click();
        return;
      }
      setVoiceError(
        jobs.length
          ? "Choose the job these resumes should be matched against, then click the attachment button again."
          : "Create a job first, then attach resumes to evaluate them.",
      );
      jobSelectRef.current?.focus();
      return;
    }
    fileInputRef.current?.click();
  };

  const loadConversation = async (id: string) => {
    stopVoiceMode();
    try {
      const response = await api.get<{
        id: string;
        messages: Array<{
          id: string;
          role: "USER" | "ASSISTANT";
          content: string;
          structuredData?: ToolResult | null;
        }>;
      }>(`/ai/conversations/${id}`);
      setConversationId(id);
      setMessages(
        response.data.messages.map((message) => ({
          id: message.id,
          role: message.role === "USER" ? "user" : "assistant",
          content: message.content,
          toolCalls: message.structuredData ? [message.structuredData] : [],
        })),
      );
      setEditingMessage(null);
      setJobDraftEdit(null);
      setManualMode(false);
    } catch (error) {
      setVoiceError(
        error instanceof Error
          ? error.message
          : "Could not open conversation history.",
      );
    }
  };

  const newChat = () => {
    stopVoiceMode();
    setConversationId(undefined);
    setMessages(initialMessages);
    setInput("");
    setEditingMessage(null);
    setJobDraftEdit(null);
    setManualMode(false);
    setVoiceError("");
  };

  const sendEditedAction = async (
    messageId: string,
    action: string,
    rawData: string,
  ) => {
    let args: Record<string, unknown>;
    try {
      args = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      setVoiceError("The edited action must be valid JSON.");
      return;
    }
    const response = await api
      .post<ToolResult>("/ai/tool-call", { tool: action, args })
      .then((r) => r.data);
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId
          ? { ...message, toolCalls: [response] }
          : message,
      ),
    );
    setEditingMessage(null);
    setJobDraftEdit(null);
    setVoiceError("");
  };

  const beginJobDraftEdit = (tool: PendingAction, messageId: string) => {
    const requirements =
      tool.data.requirements &&
      typeof tool.data.requirements === "object" &&
      !Array.isArray(tool.data.requirements)
        ? (tool.data.requirements as Record<string, unknown>)
        : {};
    setJobDraftEdit({
      title: String(tool.data.title ?? ""),
      description: String(tool.data.description ?? ""),
      department: String(tool.data.department ?? ""),
      location: String(tool.data.location ?? ""),
      employmentType: String(tool.data.employmentType ?? "FULL_TIME"),
      experienceMin:
        tool.data.experienceMin == null ? "" : String(tool.data.experienceMin),
      experienceMax:
        tool.data.experienceMax == null ? "" : String(tool.data.experienceMax),
      salaryMin: tool.data.salaryMin == null ? "" : String(tool.data.salaryMin),
      salaryMax: tool.data.salaryMax == null ? "" : String(tool.data.salaryMax),
      requiredSkills: draftArrayText(requirements["requiredSkills"]),
      preferredSkills: draftArrayText(requirements["preferredSkills"]),
      responsibilities: draftArrayText(requirements["responsibilities"]),
      education: String(requirements["education"] ?? ""),
      certifications: draftArrayText(requirements["certifications"]),
    });
    setEditingMessage(messageId);
  };

  const saveJobDraftEdit = async (messageId: string, tool: PendingAction) => {
    if (!jobDraftEdit) return;
    const currentRequirements =
      tool.data.requirements &&
      typeof tool.data.requirements === "object" &&
      !Array.isArray(tool.data.requirements)
        ? (tool.data.requirements as Record<string, unknown>)
        : {};
    const experienceMin = parseOptionalDraftNumber(jobDraftEdit.experienceMin);
    const experienceMax = parseOptionalDraftNumber(jobDraftEdit.experienceMax);
    const nextData = {
      ...tool.data,
      title: jobDraftEdit.title.trim(),
      description: jobDraftEdit.description.trim(),
      department: jobDraftEdit.department.trim() || null,
      location: jobDraftEdit.location.trim() || null,
      employmentType: jobDraftEdit.employmentType,
      experienceMin,
      experienceMax,
      salaryMin: parseOptionalDraftNumber(jobDraftEdit.salaryMin),
      salaryMax: parseOptionalDraftNumber(jobDraftEdit.salaryMax),
      researchSources: tool.researchSources ?? [],
      researchUsed: tool.researchUsed === true,
      requirements: {
        ...currentRequirements,
        requiredSkills: parseDraftLines(jobDraftEdit.requiredSkills),
        preferredSkills: parseDraftLines(jobDraftEdit.preferredSkills),
        responsibilities: parseDraftLines(jobDraftEdit.responsibilities),
        education: jobDraftEdit.education.trim() || null,
        certifications: parseDraftLines(jobDraftEdit.certifications),
        minExperience: experienceMin,
        maxExperience: experienceMax,
      },
    };
    await sendEditedAction(messageId, tool.action, JSON.stringify(nextData));
  };

  const suggestedPrompts = [
    "Show recruitment analytics",
    "Find candidates with React experience",
    "Prepare interview questions for my latest job",
    "Help me prepare a Java Backend Developer job draft",
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">AI Recruiter</h1>
          <p className="text-sm text-muted mt-1">
            Chat naturally by text or use continuous two-way voice.
          </p>
        </div>
        <button onClick={newChat} className="btn-secondary">
          <Plus className="w-4 h-4" />
          New chat
        </button>
      </div>
      {manualMode && (
        <div className="border border-hairline bg-tint rounded-md px-3 py-2 text-xs text-muted">
          OTech handled this request using verified workspace data and actions.
          General knowledge answers use Gemini when it is configured.
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 items-start">
        <aside className="card lg:sticky lg:top-20">
          <h2 className="text-sm font-semibold mb-3">Recent chats</h2>
          {historyQuery.data?.length ? (
            <div className="space-y-1">
              {historyQuery.data.map((item) => (
                <button
                  key={item.id}
                  onClick={() => void loadConversation(item.id)}
                  className={`w-full text-left p-2 rounded-md hover:bg-tint ${conversationId === item.id ? "bg-tint" : ""}`}
                >
                  <span className="flex items-center gap-2 text-sm">
                    <MessageSquare className="w-3.5 h-3.5 text-muted shrink-0" />
                    <span className="truncate">{item.title}</span>
                  </span>
                  <span className="block text-[11px] text-muted truncate pl-5">
                    {item.preview}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">
              Your saved conversations will appear here.
            </p>
          )}
        </aside>
        <section className="card min-w-0">
          <div className="flex items-center gap-2 border-b border-hairline pb-3 mb-4">
            <span className="w-8 h-8 rounded bg-tint flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-medium">OTech assistant</p>
              <p className="text-xs text-muted">
                Your chats are saved. Google Gemini manages API usage and quota;
                OTech does not expire a chat after a local message count.
              </p>
            </div>
            <span className="ml-auto text-[11px] text-muted">
              {manualMode
                ? "Workspace tools"
                : aiStatusQuery.data?.aiStatus?.configured === false
                  ? "Workspace tools"
                  : aiStatusQuery.data?.aiStatus?.configured
                    ? "Gemini available"
                    : "Checking AI status"}
            </span>
          </div>
          <div
            className="h-[min(58vh,620px)] min-h-[360px] overflow-y-auto space-y-4 pr-1"
            aria-live="polite"
          >
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[85%] min-w-0 rounded-lg px-4 py-3 ${message.role === "user" ? "bg-accent text-white" : "bg-tint text-ink"}`}
                >
                  <p className="text-sm whitespace-pre-wrap leading-6">
                    {message.role === "assistant"
                      ? renderAssistantContent(
                          readableAssistantContent(message.content),
                        )
                      : message.content}
                  </p>
                  {message.toolCalls?.map((tool, index) => (
                    <div key={`${message.id}-${index}`} className="mt-3">
                      {isLegacySchedulePreview(tool) ? (
                        <div className="bg-white border border-amber-200 rounded-md p-3 text-ink">
                          <p className="text-sm font-semibold">
                            Legacy interview scheduling preview
                          </p>
                          <p className="text-xs text-muted mt-1">
                            This older preview does not confirm whether
                            interview records were saved. Check the Interviews
                            section before retrying to avoid duplicates. New
                            scheduling requests are executed directly.
                          </p>
                        </div>
                      ) : isPendingAction(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <div className="flex flex-wrap justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold">
                                {tool.action === "create_job"
                                  ? tool.completed
                                    ? "Job draft saved"
                                    : "Review job post draft"
                                  : tool.completed
                                    ? "Action confirmed"
                                    : "Review proposed action"}
                              </p>
                              <p className="text-xs text-muted mt-1">
                                {tool.action === "create_job"
                                  ? tool.completed
                                    ? "Saved as a DRAFT · Not published"
                                    : "This will be saved as a DRAFT, not published."
                                  : `${tool.action.replace(/_/g, " ")} · Expires ${new Date(tool.expiresAt).toLocaleTimeString()}`}
                              </p>
                            </div>
                            {tool.completed && (
                              <CheckCircle2 className="w-4 h-4 text-accent" />
                            )}
                          </div>
                          {tool.action === "create_job" ? (
                            (() => {
                              const requirements =
                                tool.data.requirements &&
                                typeof tool.data.requirements === "object" &&
                                !Array.isArray(tool.data.requirements)
                                  ? (tool.data.requirements as Record<
                                      string,
                                      unknown
                                    >)
                                  : {};
                              return (
                                <div className="mt-3 space-y-3">
                                  <div className="rounded-md border border-hairline p-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[10px] rounded bg-tint px-2 py-1 font-medium">
                                        DRAFT · Not published
                                      </span>
                                      <span className="text-xs text-muted">
                                        Review before saving
                                      </span>
                                    </div>
                                    <h3 className="text-base font-semibold mt-2">
                                      {String(
                                        tool.data.title ?? "Untitled role",
                                      )}
                                    </h3>
                                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
                                      {Object.entries(tool.data)
                                        .filter(
                                          ([key]) =>
                                            ![
                                              "description",
                                              "requirements",
                                              "status",
                                            ].includes(key),
                                        )
                                        .map(([key, value]) => (
                                          <div
                                            key={key}
                                            className="rounded bg-tint px-3 py-2"
                                          >
                                            <dt className="text-[10px] uppercase tracking-wide text-muted">
                                              {key.replace(/([A-Z])/g, " $1")}
                                            </dt>
                                            <dd className="text-xs mt-1 break-words">
                                              {readableToolValue(value)}
                                            </dd>
                                          </div>
                                        ))}
                                    </dl>
                                    <h4 className="text-xs font-semibold mt-4">
                                      Job description
                                    </h4>
                                    <p className="text-xs whitespace-pre-wrap leading-5 mt-1">
                                      {String(tool.data.description ?? "")}
                                    </p>
                                    {(
                                      [
                                        "requiredSkills",
                                        "preferredSkills",
                                        "responsibilities",
                                        "education",
                                        "certifications",
                                      ] as const
                                    ).map((key) => {
                                      const value = requirements[key];
                                      const items = Array.isArray(value)
                                        ? value.filter(
                                            (entry): entry is string =>
                                              typeof entry === "string",
                                          )
                                        : [];
                                      if (
                                        typeof value !== "string" &&
                                        items.length === 0
                                      )
                                        return null;
                                      return (
                                        <div key={key}>
                                          <h4 className="text-xs font-semibold mt-3">
                                            {key.replace(/([A-Z])/g, " $1")}
                                          </h4>
                                          {typeof value === "string" ? (
                                            <p className="text-xs mt-1">
                                              {value}
                                            </p>
                                          ) : (
                                            <ul className="list-disc pl-5 text-xs mt-1 space-y-1">
                                              {items.map((item) => (
                                                <li key={item}>{item}</li>
                                              ))}
                                            </ul>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  {tool.researchSources?.length ? (
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wide text-muted font-semibold">
                                        Research sources
                                      </p>
                                      <ul className="mt-1 space-y-1">
                                        {tool.researchSources.map((source) => (
                                          <li key={source.uri}>
                                            <a
                                              href={source.uri}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="text-xs underline break-all"
                                            >
                                              {source.title}
                                            </a>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-muted">
                                      {tool.researchUsed
                                        ? "Online research informed this draft, but source links were not returned."
                                        : "Web research was unavailable. This draft uses a conservative role-specific starter template."}
                                    </p>
                                  )}
                                </div>
                              );
                            })()
                          ) : (
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                              {Object.entries(tool.data)
                                .filter(
                                  ([key]) =>
                                    tool.action !== "schedule_interviews" ||
                                    !["interviews", "candidates"].includes(key),
                                )
                                .map(([key, value]) => (
                                  <div
                                    key={key}
                                    className="rounded bg-tint px-3 py-2"
                                  >
                                    <dt className="text-[10px] uppercase tracking-wide text-muted">
                                      {key.replace(/([A-Z])/g, " $1")}
                                    </dt>
                                    <dd className="text-xs mt-1 break-words">
                                      {readableToolValue(value)}
                                    </dd>
                                  </div>
                                ))}
                            </dl>
                          )}
                          {!tool.completed && (
                            <div className="flex flex-wrap gap-2 mt-3">
                              <button
                                onClick={() =>
                                  tool.action === "create_job"
                                    ? beginJobDraftEdit(tool, message.id)
                                    : (setEditingMessage(message.id),
                                      setEditValue(
                                        JSON.stringify(tool.data, null, 2),
                                      ))
                                }
                                className="btn-secondary"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                {tool.action === "create_job"
                                  ? "Edit job draft"
                                  : "Edit"}
                              </button>
                              {tool.action !== "create_job" && (
                                <button
                                  onClick={() =>
                                    void sendEditedAction(
                                      message.id,
                                      tool.action,
                                      JSON.stringify(tool.data),
                                    )
                                  }
                                  className="btn-secondary"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Regenerate
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  void navigator.clipboard.writeText(
                                    JSON.stringify(tool.data, null, 2),
                                  )
                                }
                                className="btn-secondary"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                Copy
                              </button>
                              <button
                                onClick={() =>
                                  confirmMutation.mutate(tool.confirmationToken)
                                }
                                disabled={confirmMutation.isPending}
                                className="btn-primary"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {confirmMutation.isPending
                                  ? "Confirming…"
                                  : tool.action === "create_job"
                                    ? "Confirm and save draft"
                                    : "Confirm action"}
                              </button>
                            </div>
                          )}
                          {editingMessage === message.id &&
                            tool.action === "create_job" &&
                            jobDraftEdit && (
                              <div className="mt-3 space-y-3 rounded-md border border-hairline p-3">
                                <p className="text-sm font-semibold">
                                  Edit job draft
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <label className="text-xs">
                                    Job title
                                    <input
                                      className="input-base mt-1"
                                      value={jobDraftEdit.title}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          title: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Department
                                    <input
                                      className="input-base mt-1"
                                      value={jobDraftEdit.department}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          department: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Location
                                    <input
                                      className="input-base mt-1"
                                      value={jobDraftEdit.location}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          location: event.target.value,
                                        })
                                      }
                                      placeholder="Not specified"
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Employment type
                                    <select
                                      className="input-base mt-1"
                                      value={jobDraftEdit.employmentType}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          employmentType: event.target.value,
                                        })
                                      }
                                    >
                                      <option value="FULL_TIME">
                                        Full-time
                                      </option>
                                      <option value="PART_TIME">
                                        Part-time
                                      </option>
                                      <option value="CONTRACT">Contract</option>
                                      <option value="REMOTE">Remote</option>
                                      <option value="INTERNSHIP">
                                        Internship
                                      </option>
                                    </select>
                                  </label>
                                  <label className="text-xs">
                                    Minimum experience (years)
                                    <input
                                      type="number"
                                      min="0"
                                      className="input-base mt-1"
                                      value={jobDraftEdit.experienceMin}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          experienceMin: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Maximum experience (years)
                                    <input
                                      type="number"
                                      min="0"
                                      className="input-base mt-1"
                                      value={jobDraftEdit.experienceMax}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          experienceMax: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Minimum salary
                                    <input
                                      type="number"
                                      min="0"
                                      className="input-base mt-1"
                                      value={jobDraftEdit.salaryMin}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          salaryMin: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Maximum salary
                                    <input
                                      type="number"
                                      min="0"
                                      className="input-base mt-1"
                                      value={jobDraftEdit.salaryMax}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          salaryMax: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                </div>
                                <label className="block text-xs">
                                  Job description
                                  <textarea
                                    rows={10}
                                    className="input-base mt-1"
                                    value={jobDraftEdit.description}
                                    onChange={(event) =>
                                      setJobDraftEdit({
                                        ...jobDraftEdit,
                                        description: event.target.value,
                                      })
                                    }
                                  />
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <label className="text-xs">
                                    Required skills (one per line)
                                    <textarea
                                      rows={4}
                                      className="input-base mt-1"
                                      value={jobDraftEdit.requiredSkills}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          requiredSkills: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Preferred skills (one per line)
                                    <textarea
                                      rows={4}
                                      className="input-base mt-1"
                                      value={jobDraftEdit.preferredSkills}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          preferredSkills: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Responsibilities (one per line)
                                    <textarea
                                      rows={4}
                                      className="input-base mt-1"
                                      value={jobDraftEdit.responsibilities}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          responsibilities: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <label className="text-xs">
                                    Education
                                    <textarea
                                      rows={4}
                                      className="input-base mt-1"
                                      value={jobDraftEdit.education}
                                      onChange={(event) =>
                                        setJobDraftEdit({
                                          ...jobDraftEdit,
                                          education: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                </div>
                                <label className="block text-xs">
                                  Certifications (one per line)
                                  <textarea
                                    rows={3}
                                    className="input-base mt-1"
                                    value={jobDraftEdit.certifications}
                                    onChange={(event) =>
                                      setJobDraftEdit({
                                        ...jobDraftEdit,
                                        certifications: event.target.value,
                                      })
                                    }
                                  />
                                </label>
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => {
                                      setEditingMessage(null);
                                      setJobDraftEdit(null);
                                    }}
                                    className="btn-secondary"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() =>
                                      void saveJobDraftEdit(
                                        message.id,
                                        tool,
                                      ).catch((error: unknown) =>
                                        setVoiceError(
                                          error instanceof Error
                                            ? error.message
                                            : "Could not update job draft.",
                                        ),
                                      )
                                    }
                                    className="btn-primary"
                                  >
                                    Save edited draft
                                  </button>
                                </div>
                              </div>
                            )}
                          {editingMessage === message.id &&
                            tool.action !== "create_job" && (
                              <div className="mt-3 space-y-2">
                                <label className="block text-xs text-muted">
                                  Edit proposed JSON
                                  <textarea
                                    rows={8}
                                    value={editValue}
                                    onChange={(event) =>
                                      setEditValue(event.target.value)
                                    }
                                    className="input-base mt-1 font-mono text-xs"
                                  />
                                </label>
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => setEditingMessage(null)}
                                    className="btn-secondary"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() =>
                                      void sendEditedAction(
                                        message.id,
                                        tool.action,
                                        editValue,
                                      ).catch((error: unknown) =>
                                        setVoiceError(
                                          error instanceof Error
                                            ? error.message
                                            : "Could not update proposed action.",
                                        ),
                                      )
                                    }
                                    className="btn-primary"
                                  >
                                    Save new preview
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      ) : isScheduledInterviewsResult(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <p className="text-sm font-semibold">
                              {tool.count} interviews scheduled
                            </p>
                          </div>
                          <p className="text-xs text-muted mt-1">
                            {tool.jobTitle} ·{" "}
                            {tool.interviews[0]
                              ? new Date(
                                  tool.interviews[0].scheduledAt,
                                ).toLocaleString("en-IN", {
                                  timeZone: "Asia/Kolkata",
                                }) + " IST"
                              : "Scheduled"}
                          </p>
                          <ol className="list-decimal pl-5 mt-2 space-y-1">
                            {tool.interviews.map((interview) => (
                              <li key={interview.id} className="text-xs">
                                {interview.candidate.fullName || "Candidate"} ·{" "}
                                {interview.durationMin} minutes
                              </li>
                            ))}
                          </ol>
                          <p className="text-[11px] text-muted mt-2">
                            Saved in the Interviews section.
                          </p>
                        </div>
                      ) : isScheduledInterviewResult(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <p className="text-sm font-semibold">
                              Interview scheduled
                            </p>
                          </div>
                          <p className="text-xs text-muted mt-1">
                            {tool.interview.candidate.fullName || "Candidate"} ·{" "}
                            {tool.interview.job?.title || "Selected job"} ·{" "}
                            {new Date(
                              tool.interview.scheduledAt,
                            ).toLocaleString("en-IN", {
                              timeZone: "Asia/Kolkata",
                            })}{" "}
                            IST
                          </p>
                          <p className="text-[11px] text-muted mt-2">
                            Saved in the Interviews section.
                          </p>
                        </div>
                      ) : isPostingDraft(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold">
                                {tool.title} · {tool.platform}
                              </p>
                              <p className="text-xs text-muted mt-1">
                                Saved draft · not published
                              </p>
                            </div>
                            <span className="text-[10px] rounded bg-tint px-2 py-1">
                              Draft ready
                            </span>
                          </div>
                          <p className="text-xs text-muted mt-2">
                            {tool.message}
                          </p>
                          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-tint p-3 text-xs">
                            {tool.content}
                          </pre>
                          <div className="flex flex-wrap gap-2 mt-3">
                            <button
                              onClick={() =>
                                void navigator.clipboard.writeText(tool.content)
                              }
                              className="btn-secondary"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copy platform copy
                            </button>
                            {tool.platformUrl && (
                              <button
                                onClick={() =>
                                  openPostingPlatform(
                                    tool.platformUrl as string,
                                  )
                                }
                                className="btn-primary"
                              >
                                Open {tool.platform}{" "}
                                <span aria-hidden="true">↗</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : isPlatformList(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <p className="text-sm font-semibold">
                            Suggested job channels
                          </p>
                          <p className="text-xs text-muted mt-1">
                            Recommendations are based on the saved job brief.
                            Select a channel in your next message to prepare its
                            format.
                          </p>
                          <div className="mt-3 space-y-2">
                            {(tool.platforms as PlatformChoice[]).map(
                              (platform) => (
                                <div
                                  key={platform.id}
                                  className="rounded border border-hairline p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-medium">
                                      {platform.name}
                                    </p>
                                    <span
                                      className={`text-[10px] rounded px-2 py-1 ${platform.recommended ? "bg-emerald-50 text-emerald-700" : "bg-tint text-muted"}`}
                                    >
                                      {platform.recommended
                                        ? "Recommended"
                                        : "Optional"}
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted mt-1">
                                    {platform.reason}
                                  </p>
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      ) : isCandidateRanking(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <p className="text-sm font-semibold">
                            Top evaluated candidates
                          </p>
                          <p className="text-xs text-muted mt-1">
                            Scores use the saved scoring preferences for the job
                            (or your default preferences). They support human
                            review and are not hiring decisions.
                          </p>
                          <p className="text-[11px] text-muted mt-2">
                            Weights: Skills{" "}
                            {tool.scoringPreferences.requiredSkillsWeight}% ·
                            Experience{" "}
                            {tool.scoringPreferences.experienceWeight}% ·
                            Projects {tool.scoringPreferences.projectWeight}% ·
                            Preferred skills{" "}
                            {tool.scoringPreferences.preferredSkillsWeight}% ·
                            Education {tool.scoringPreferences.educationWeight}
                            %.
                          </p>
                          {Array.isArray(tool.pendingBatches) &&
                            (tool.pendingBatches as PendingResumeBatch[])
                              .length > 0 && (
                              <p className="text-xs text-amber-700 bg-amber-50 rounded p-2 mt-2">
                                {(
                                  tool.pendingBatches as PendingResumeBatch[]
                                ).reduce(
                                  (sum, batch) =>
                                    sum +
                                    batch.totalFiles -
                                    batch.processedFiles,
                                  0,
                                )}{" "}
                                resume file(s) are still processing. Refresh the
                                ranking after the batch completes.
                              </p>
                            )}
                          <div className="mt-3 space-y-2">
                            {(tool.candidates as RankedCandidate[])
                              .slice(0, 10)
                              .map((candidate, rank) => (
                                <div
                                  key={candidate.id}
                                  className="rounded border border-hairline p-3"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="text-sm font-medium">
                                        {rank + 1}.{" "}
                                        {candidate.fullName ||
                                          "Name not extracted"}
                                      </p>
                                      <p className="text-xs text-muted mt-1">
                                        {candidate.currentTitle ||
                                          "Current title not recorded"}{" "}
                                        ·{" "}
                                        {candidate.totalExperienceYears == null
                                          ? "Experience not stated"
                                          : `${candidate.totalExperienceYears} years`}
                                      </p>
                                    </div>
                                    <span className="text-sm font-semibold num">
                                      {candidate.score == null
                                        ? "Not scored"
                                        : `${candidate.score}%`}
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted mt-2">
                                    {candidate.skills.slice(0, 8).join(", ") ||
                                      "No parsed skills"}
                                  </p>
                                  {candidate.evaluation && (
                                    <div className="mt-2 space-y-1">
                                      <p className="text-xs">
                                        <span className="font-medium">
                                          Evidence matched:
                                        </span>{" "}
                                        {candidate.evaluation.matchedRequirements
                                          .slice(0, 6)
                                          .join(", ") ||
                                          "No explicit requirements matched"}
                                      </p>
                                      {candidate.evaluation
                                        .undocumentedRequirements.length >
                                        0 && (
                                        <p className="text-xs text-muted">
                                          <span className="font-medium">
                                            Not documented:
                                          </span>{" "}
                                          {candidate.evaluation.undocumentedRequirements
                                            .slice(0, 5)
                                            .join(", ")}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                  <div className="flex flex-wrap gap-2 mt-2">
                                    {candidate.resumes.map((resume) => (
                                      <button
                                        key={resume.id}
                                        onClick={() =>
                                          void downloadResumeFile(
                                            resume.downloadPath,
                                            resume.fileName,
                                          ).catch((error: unknown) =>
                                            setVoiceError(
                                              error instanceof Error
                                                ? error.message
                                                : "Resume download failed.",
                                            ),
                                          )
                                        }
                                        className="text-xs underline text-accent"
                                      >
                                        Download {resume.fileName}
                                      </button>
                                    ))}
                                    <a
                                      href={`/candidates/${candidate.id}`}
                                      className="text-xs underline text-accent"
                                    >
                                      Candidate profile
                                    </a>
                                  </div>
                                </div>
                              ))}
                          </div>
                          {(tool.candidates as RankedCandidate[]).length ===
                            0 && (
                            <p className="text-xs text-muted mt-3">
                              No candidate evaluations are available for this
                              job yet. Upload resumes and wait for the batch to
                              complete.
                            </p>
                          )}
                        </div>
                      ) : isInterviewListResult(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <p className="text-sm font-semibold">
                            Interview schedule
                          </p>
                          {tool.interviews.length ? (
                            <div className="mt-3 space-y-2">
                              {tool.interviews.map((interview) => (
                                <div
                                  key={interview.id}
                                  className="rounded border border-hairline p-3"
                                >
                                  <p className="text-sm font-medium">
                                    {interview.candidate.fullName ||
                                      "Candidate"}{" "}
                                    ·{" "}
                                    {interview.job?.title || "Role not linked"}
                                  </p>
                                  <p className="text-xs text-muted mt-1">
                                    {new Date(
                                      interview.scheduledAt,
                                    ).toLocaleString()}{" "}
                                    · {interview.durationMin} min ·{" "}
                                    {interview.status.replace(/_/g, " ")}
                                  </p>
                                  {interview.interviewer ? (
                                    <p className="text-xs text-muted">
                                      Interviewer: {interview.interviewer}
                                    </p>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-muted mt-2">
                              No interviews scheduled.
                            </p>
                          )}
                        </div>
                      ) : isAnalyticsResult(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <p className="text-sm font-semibold">
                            Recruitment overview
                          </p>
                          <p className="text-xs text-muted mt-1">
                            Live figures from your saved OTech workspace.
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                            {[
                              ["Total jobs", tool.totalJobs],
                              ["Active jobs", tool.activeJobs],
                              ["Candidates", tool.totalCandidates],
                              ["Resumes scored", tool.totalResumes],
                              ["Shortlisted", tool.shortlisted],
                              ["Interviews", tool.interviews],
                              ["Selected", tool.selected],
                              ["Rejected", tool.rejected],
                              ["Average match", `${tool.averageScore}%`],
                              [
                                "Average time to hire",
                                tool.timeToHire == null
                                  ? "Not available"
                                  : `${tool.timeToHire} days`,
                              ],
                            ].map(([label, value]) => (
                              <div
                                key={String(label)}
                                className="rounded border border-hairline px-3 py-2"
                              >
                                <p className="text-[10px] uppercase tracking-wide text-muted">
                                  {label}
                                </p>
                                <p className="text-lg font-semibold num mt-1">
                                  {value}
                                </p>
                              </div>
                            ))}
                          </div>
                          {tool.candidatesByStage?.length ? (
                            <div className="mt-4">
                              <p className="text-xs font-semibold mb-2">
                                Candidate pipeline
                              </p>
                              <div className="space-y-2">
                                {tool.candidatesByStage.map((stage) => (
                                  <div
                                    key={stage.stage}
                                    className="flex items-center gap-3 text-xs"
                                  >
                                    <span className="w-36 text-muted">
                                      {stage.stage}
                                    </span>
                                    <div className="h-2 bg-tint rounded-full overflow-hidden flex-1">
                                      <div
                                        className="h-full bg-accent"
                                        style={{
                                          width: `${tool.totalCandidates ? Math.min(100, (stage.count / tool.totalCandidates) * 100) : 0}%`,
                                        }}
                                      />
                                    </div>
                                    <span className="num w-6 text-right">
                                      {stage.count}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                          {tool.frequentMatchedSkills?.length ? (
                            <p className="text-xs mt-4">
                              <span className="font-semibold">
                                Frequently matched skills:
                              </span>{" "}
                              {tool.frequentMatchedSkills
                                .map((item) => `${item.label} (${item.count})`)
                                .join(" · ")}
                            </p>
                          ) : null}
                          {tool.undocumentedRequirements?.length ? (
                            <p className="text-xs text-muted mt-2">
                              <span className="font-semibold">
                                Common evidence gaps:
                              </span>{" "}
                              {tool.undocumentedRequirements
                                .map((item) => `${item.label} (${item.count})`)
                                .join(" · ")}
                            </p>
                          ) : null}
                        </div>
                      ) : isInterviewQuestionsResult(tool) ? (
                        <div className="bg-white border border-hairline rounded-md p-3 text-ink">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">
                              Interview questions
                            </p>
                            <span className="text-[10px] rounded bg-tint px-2 py-1">
                              {tool.questions.length} questions ·{" "}
                              {tool.mode === "ai"
                                ? "AI generated"
                                : "Evidence-based template"}
                            </span>
                          </div>
                          <div className="mt-3 space-y-3">
                            {tool.questions.map((question, questionIndex) => (
                              <div
                                key={`${question.category}-${questionIndex}`}
                                className="rounded border border-hairline p-3"
                              >
                                <div className="text-[10px] uppercase tracking-wide text-muted">
                                  {questionIndex + 1}.{" "}
                                  {(question.category || "GENERAL").replace(
                                    /_/g,
                                    " ",
                                  )}
                                </div>
                                <p className="text-sm font-medium mt-1">
                                  {question.question}
                                </p>
                                {question.hint ? (
                                  <p className="text-xs text-muted mt-2">
                                    Interviewer guidance: {question.hint}
                                  </p>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="border border-white/20 bg-white/70 rounded p-3 text-sm text-ink">
                          <p className="font-semibold text-xs mb-2">
                            Action details
                          </p>
                          <dl className="space-y-1">
                            {Object.entries(tool)
                              .filter(([key]) => key !== "action")
                              .map(([key, value]) => (
                                <div
                                  key={key}
                                  className="flex flex-col sm:flex-row gap-1"
                                >
                                  <dt className="text-muted min-w-32">
                                    {key.replace(/([A-Z])/g, " $1")}:
                                  </dt>
                                  <dd className="break-words">
                                    {readableToolValue(value)}
                                  </dd>
                                </div>
                              ))}
                          </dl>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {chatMutation.isPending && (
              <div className="text-xs text-muted py-3">OTech is thinking…</div>
            )}
            <div ref={messagesEndRef} />
          </div>
          <div className="mt-4 pt-3 border-t border-hairline">
            <p className="text-[11px] uppercase tracking-wide text-muted mb-2">
              Suggested prompts
            </p>
            <div className="flex flex-wrap gap-2 mb-4">
              {suggestedPrompts.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => setInput(prompt)}
                  className="text-xs px-3 py-2 rounded-md bg-tint text-muted hover:text-ink"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
              className="flex items-end gap-2"
            >
              <button
                type="button"
                onClick={handleAttachClick}
                disabled={resumeUpload.isPending || jobsQuery.isLoading}
                className="p-3 rounded-md border border-hairline text-muted hover:bg-tint disabled:opacity-40"
                aria-label="Attach resumes"
                title="Attach PDF, DOCX or ZIP resumes for a selected job"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={voiceModeActive ? stopRecordingAndSend : startVoice}
                disabled={
                  !voiceSupported ||
                  restoringConversation ||
                  (voiceModeActive &&
                    (!listening ||
                      transcribingVoice ||
                      chatMutation.isPending ||
                      speaking))
                }
                title={
                  voiceSupported
                    ? voiceModeActive
                      ? "Stop recording and send this message"
                      : "Start voice conversation"
                    : "Audio recording is not supported in this browser"
                }
                className={`p-3 rounded-md border hover:bg-tint disabled:opacity-40 ${voiceModeActive ? "border-red-400 bg-red-50 text-red-600" : "border-hairline text-muted"}`}
                aria-label={
                  voiceModeActive
                    ? "Stop recording and send voice message"
                    : "Start voice conversation"
                }
              >
                {voiceModeActive ? (
                  <Square className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    submit();
                  }
                }}
                rows={2}
                placeholder={
                  restoringConversation
                    ? "Restoring your chat…"
                    : "Message OTech…"
                }
                className="input-base flex-1 resize-none"
                aria-label="Message OTech"
              />
              <button
                type="submit"
                disabled={
                  chatMutation.isPending ||
                  restoringConversation ||
                  !input.trim()
                }
                className="p-3 rounded-md bg-accent text-white disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip"
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                const targetJobId =
                  uploadJobId ||
                  (jobsQuery.data?.jobs.length === 1
                    ? jobsQuery.data.jobs[0]!.id
                    : "");
                if (files.length) {
                  if (targetJobId)
                    resumeUpload.mutate({ files, jobId: targetJobId });
                  else
                    setVoiceError(
                      "Choose the job these resumes should be evaluated against.",
                    );
                }
                event.currentTarget.value = "";
              }}
            />
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-2">
              <label className="text-xs text-muted">
                Evaluate attachments against
                <select
                  ref={jobSelectRef}
                  value={uploadJobId}
                  onChange={(event) => setUploadJobId(event.target.value)}
                  className="input-base mt-1 sm:ml-2 sm:mt-0 sm:inline-block sm:w-64"
                  aria-label="Job for attached resumes"
                >
                  <option value="">Choose a job</option>
                  {(jobsQuery.data?.jobs ?? []).map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-xs text-muted">
                PDF, DOCX or ZIP (ZIP archives are expanded) · uses saved
                job/default scoring weights · uploaded to Resume Intelligence
              </span>
              {resumeUpload.isPending && (
                <span className="text-xs text-muted">
                  Uploading resume archive…
                </span>
              )}
              {autoRankBatch && (
                <span className="text-xs text-muted">
                  Processing resumes; OTech will rank them automatically when
                  finished…
                </span>
              )}
            </div>
            <div className="min-h-5 mt-2 text-xs text-muted" aria-live="polite">
              {resumeUpload.isError
                ? resumeUpload.error instanceof Error
                  ? resumeUpload.error.message
                  : "Resume upload failed."
                : voiceError
                  ? voiceError
                  : voiceModeActive
                    ? listening
                      ? "Recording continuously. Live words appear as you speak when browser speech support is available. Click Stop & Send to submit."
                      : transcribingVoice
                        ? "Transcribing your voice note… It will be sent automatically when transcription finishes."
                        : speaking
                          ? "OTech is speaking… Recording will restart automatically after the reply."
                          : chatMutation.isPending
                            ? "OTech is thinking… Voice recording will resume after the answer."
                            : "Voice conversation is active. Speak naturally, then click Stop & Send."
                    : voiceError ||
                      (voiceSupported
                        ? "Text chat and continuous voice chat are available."
                        : "Audio recording is not supported in this browser. Text commands are available.")}
            </div>
            {voiceModeActive && (
              <button
                onClick={stopVoiceMode}
                className="text-xs text-muted underline mt-1"
              >
                End voice conversation
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
