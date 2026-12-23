import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { FileText, Copy, Download } from "lucide-react";
import { api } from "@/lib/api";
import { useUnsavedChanges } from "@/hooks/unsavedChanges";

type Job = { id: string; title: string; description: string; status: string };
type JobPosting = {
  id: string;
  platform: string;
  title: string;
  content: string;
  qualityScore: number | null;
  issues: string[] | null;
  createdAt: string;
  autoPublished?: false;
};
type PlatformRecommendation = {
  id: string;
  name: string;
  url: string;
  recommended: boolean;
  reason: string;
};
type JobQuality = {
  quality: number;
  issues: Array<{
    code: string;
    severity: "high" | "medium" | "low";
    message: string;
    suggestion: string;
  }>;
  suggestions: string[];
};

export default function JobPublishingPage() {
  const [searchParams] = useSearchParams();
  const [jobId, setJobId] = useState(searchParams.get("jobId") ?? "");
  const [platform, setPlatform] = useState("linkedin");
  const [content, setContent] = useState("");
  const [jdTitle, setJdTitle] = useState("");
  const [jdDetails, setJdDetails] = useState("");
  const [generatedJd, setGeneratedJd] = useState("");
  const [notice, setNotice] = useState("");
  const queryClient = useQueryClient();
  const jobs = useQuery<{ jobs: Job[] }>({
    queryKey: ["jobs-for-postings"],
    queryFn: () =>
      api.get<{ jobs: Job[] }>("/jobs?page=1&pageSize=100").then((r) => r.data),
  });
  const { data, isLoading, isError } = useQuery<{ postings: JobPosting[] }>({
    queryKey: ["postings"],
    queryFn: () =>
      api.get<{ postings: JobPosting[] }>("/postings").then((r) => r.data),
  });
  const platformRecommendations = useQuery<PlatformRecommendation[]>({
    queryKey: ["posting-platforms", jobId],
    queryFn: () =>
      api
        .get<PlatformRecommendation[]>(
          `/postings/platforms?jobId=${encodeURIComponent(jobId)}`,
        )
        .then((r) => r.data),
    enabled: Boolean(jobId),
  });
  const [qualityResult, setQualityResult] = useState<JobQuality | null>(null);
  useUnsavedChanges(
    "job-publishing-drafts",
    Boolean(
      jdTitle.trim() ||
      jdDetails.trim() ||
      generatedJd.trim() ||
      content.trim(),
    ),
  );
  const clearDraft = () => {
    setJdTitle("");
    setJdDetails("");
    setGeneratedJd("");
    setContent("");
    setQualityResult(null);
    setNotice("Draft fields cleared.");
  };
  const analyzeJob = useMutation({
    mutationFn: () =>
      api
        .post<JobQuality>("/ai/tool-call", {
          tool: "analyze_job",
          args: { jobId },
        })
        .then((r) => r.data),
    onSuccess: setQualityResult,
  });
  const generateJd = useMutation({
    mutationFn: () =>
      api.post<{ content: string; mode: string }>("/ai/tool-call", {
        tool: "generate_jd",
        args: { title: jdTitle, details: jdDetails },
      }),
    onSuccess: (result) => {
      setGeneratedJd(result.data.content);
      setNotice(
        result.data.mode === "manual"
          ? "Gemini is unavailable. A template draft was created; review and edit it."
          : "Draft generated. Review and edit it before use.",
      );
    },
  });
  const generatePosting = useMutation({
    mutationFn: () =>
      api.post<JobPosting>("/postings/generate", {
        jobId,
        platform,
        ...(content.trim().length >= 50 ? { content: content.trim() } : {}),
      }),
    onSuccess: async () => {
      setContent("");
      setNotice(
        "Platform copy saved. It has not been published automatically.",
      );
      await queryClient.invalidateQueries({ queryKey: ["postings"] });
    },
  });
  const copyText = async (value: string) => {
    await navigator.clipboard.writeText(value);
    setNotice("Copied to clipboard.");
  };
  const downloadText = (posting: JobPosting) => {
    const blob = new Blob([posting.content], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${posting.platform}-${posting.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Job Publishing</h1>
          <p className="text-sm text-muted mt-1">
            Create job descriptions and platform-specific copy. Review and
            publish manually on each platform.
          </p>
        </div>
        <button
          type="button"
          onClick={clearDraft}
          className="btn-secondary"
          disabled={!jdTitle && !jdDetails && !generatedJd && !content}
        >
          Clear unsaved draft
        </button>
      </div>
      <section className="card">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-4 h-4 text-muted" />
          <h2 className="font-semibold">Job description generator</h2>
        </div>
        <p className="text-xs text-muted mb-3">
          Use confirmed role facts. The AI fallback never invents salary,
          location or benefits.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-3">
          <label className="block text-xs text-muted">
            Job title
            <input
              value={jdTitle}
              onChange={(e) => setJdTitle(e.target.value)}
              className="input-base mt-1"
              placeholder="Java Backend Developer"
            />
          </label>
          <label className="block text-xs text-muted">
            Confirmed role details
            <textarea
              rows={3}
              value={jdDetails}
              onChange={(e) => setJdDetails(e.target.value)}
              className="input-base mt-1"
              placeholder="Team, responsibilities, required skills, experience range..."
            />
          </label>
        </div>
        <button
          onClick={() => generateJd.mutate()}
          disabled={!jdTitle.trim() || generateJd.isPending}
          className="btn-primary mt-3"
        >
          <FileText className="w-4 h-4" />
          {generateJd.isPending ? "Generating…" : "Generate draft"}
        </button>
        {generateJd.isError && (
          <p className="text-sm text-red-600 mt-2">
            {generateJd.error instanceof Error
              ? generateJd.error.message
              : "Draft generation failed."}
          </p>
        )}
        {generatedJd && (
          <div className="mt-4">
            <textarea
              aria-label="Editable generated job description"
              value={generatedJd}
              onChange={(e) => setGeneratedJd(e.target.value)}
              rows={12}
              className="input-base font-mono text-xs"
            />
            <div className="flex justify-end mt-2">
              <button
                onClick={() => void copyText(generatedJd)}
                className="btn-secondary"
              >
                <Copy className="w-4 h-4" />
                Copy job description
              </button>
            </div>
          </div>
        )}
      </section>
      <section className="card">
        <h2 className="font-semibold mb-3">Prepare platform copy</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs text-muted">
            Job
            <select
              value={jobId}
              onChange={(e) => setJobId(e.target.value)}
              className="input-base mt-1"
            >
              <option value="">Select a job</option>
              {(jobs.data?.jobs ?? []).map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-muted">
            Platform
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="input-base mt-1"
            >
              <option value="linkedin">LinkedIn</option>
              <option value="naukri">Naukri</option>
              <option value="indeed">Indeed</option>
              <option value="wellfound">Wellfound</option>
              <option value="internshala">Internshala</option>
            </select>
          </label>
        </div>
        {jobId && (
          <div className="mt-3 rounded-md border border-hairline bg-tint p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                Suggested channels for this role
              </h3>
              <span className="text-[11px] text-muted">
                Heuristic recommendations based on the saved job brief
              </span>
            </div>
            {platformRecommendations.isLoading ? (
              <div className="h-12 animate-pulse bg-white rounded mt-2" />
            ) : platformRecommendations.data ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {platformRecommendations.data.map((item) => (
                  <div
                    key={item.id}
                    className="rounded border border-hairline bg-white p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{item.name}</span>
                      <span className="text-[10px] uppercase tracking-wide text-muted">
                        {item.recommended ? "Suggested" : "Optional"}
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-1">{item.reason}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted mt-2">
                Could not load channel recommendations.
              </p>
            )}
          </div>
        )}
        <label className="block text-xs text-muted mt-3">
          Optional edited copy (leave blank to generate from the job)
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={6}
            className="input-base mt-1"
            placeholder="Paste or edit platform-ready job copy. At least 50 characters when supplied."
          />
        </label>
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            onClick={() => analyzeJob.mutate()}
            disabled={!jobId || analyzeJob.isPending}
            className="btn-secondary"
          >
            {analyzeJob.isPending ? "Analyzing…" : "Analyze job brief"}
          </button>
          <button
            onClick={() => generatePosting.mutate()}
            disabled={
              !jobId ||
              generatePosting.isPending ||
              (content.trim().length > 0 && content.trim().length < 50)
            }
            className="btn-primary"
          >
            <FileText className="w-4 h-4" />
            {generatePosting.isPending
              ? "Preparing…"
              : "Generate platform copy"}
          </button>
        </div>
        {analyzeJob.isError && (
          <p className="text-sm text-red-600 mt-2">
            {analyzeJob.error instanceof Error
              ? analyzeJob.error.message
              : "Job analysis failed."}
          </p>
        )}
        {qualityResult && (
          <div className="mt-4 border border-hairline rounded-md p-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Job brief quality</h3>
              <span className="num text-sm font-semibold">
                {qualityResult.quality}/100
              </span>
            </div>
            {qualityResult.issues.length ? (
              <ul className="mt-3 space-y-3">
                {qualityResult.issues.map((issue) => (
                  <li key={issue.code} className="text-sm">
                    <p>
                      <span className="text-[10px] uppercase tracking-wide text-muted mr-2">
                        {issue.severity}
                      </span>
                      {issue.message}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      Suggested fix: {issue.suggestion}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted mt-2">
                No quality issues were found in the saved job brief.
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-muted mt-2">
          OTech prepares platform-specific drafts and opens the official
          employer page. Review and submit each post yourself; automated
          publishing requires a platform-authorized integration.
        </p>
        {generatePosting.isError && (
          <p className="text-sm text-red-600 mt-2">
            {generatePosting.error instanceof Error
              ? generatePosting.error.message
              : "Posting generation failed."}
          </p>
        )}
      </section>
      {notice && (
        <p className="text-sm text-green-700" role="status">
          {notice}
        </p>
      )}
      <section className="card">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Saved posting drafts</h2>
          <span className="text-xs text-muted">
            {data?.postings.length ?? 0} saved
          </span>
        </div>
        {isLoading ? (
          <div className="h-40 bg-tint rounded animate-pulse" />
        ) : isError ? (
          <p className="text-sm text-muted">
            Posting drafts could not be loaded.
          </p>
        ) : data?.postings.length ? (
          <div className="space-y-3">
            {data.postings.map((posting) => (
              <article
                key={posting.id}
                className="border border-hairline rounded-md p-4"
              >
                <div className="flex flex-col sm:flex-row sm:justify-between gap-3">
                  <div>
                    <h3 className="font-medium">{posting.title}</h3>
                    <p className="text-xs text-muted mt-1">
                      {posting.platform} · Created{" "}
                      {new Date(posting.createdAt).toLocaleDateString()} ·{" "}
                      {posting.qualityScore ?? "—"} quality score
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => void copyText(posting.content)}
                      className="btn-secondary"
                    >
                      <Copy className="w-4 h-4" />
                      Copy
                    </button>
                    <button
                      onClick={() => downloadText(posting)}
                      className="btn-secondary"
                      aria-label="Download draft"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-muted whitespace-pre-wrap line-clamp-4 mt-3">
                  {posting.content}
                </p>
                {Array.isArray(posting.issues) && posting.issues.length > 0 && (
                  <ul className="mt-3 text-xs text-muted list-disc pl-5">
                    {posting.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] text-muted mt-3">
                  Draft only · not published ·{" "}
                  <a
                    href={
                      posting.platform === "linkedin"
                        ? "https://www.linkedin.com/talent/post-a-job"
                        : posting.platform === "naukri"
                          ? "https://enterprise.naukri.com/recruit/login"
                          : posting.platform === "indeed"
                            ? "https://in.indeed.com/hire/post-job"
                            : posting.platform === "wellfound"
                              ? "https://reach.wellfound.com/post-a-job"
                              : "https://internshala.com/post-job/"
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-accent"
                  >
                    Open platform
                  </a>
                </p>
              </article>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-muted">
            No saved posting drafts yet.
          </div>
        )}
      </section>
    </div>
  );
}
