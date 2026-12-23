import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Download,
  Eye,
  BookmarkCheck,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import PdfEvidenceViewer from "@/components/PdfEvidenceViewer";

type ResumeItem = {
  id: string;
  fileName: string;
  mimeType: string;
  status: string;
  score: number | null;
  createdAt: string;
};
type CandidateNote = {
  id: string;
  content: string;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
};
type Candidate = {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  headline: string | null;
  summary: string | null;
  currentCompany: string | null;
  currentTitle: string | null;
  totalExperienceYears: number | null;
  stage: string;
  isSaved: boolean;
  score: number | null;
  skills: Array<{ id: string; name: string; years: number | null }>;
  evaluations: Array<{
    id: string;
    score: number;
    jobId: string;
    resumeId: string | null;
    requiredSkillsScore: number | null;
    experienceScore: number | null;
    projectScore: number | null;
    preferredSkillsScore: number | null;
    educationScore: number | null;
    matchedRequirements: string[];
    undocumentedRequirements: string[];
    verifyInInterview: string[];
    evidence: Array<{
      id: string;
      category: string;
      claim: string;
      excerpt: string | null;
    }>;
    job: { id: string; title: string };
  }>;
  resumes: ResumeItem[];
  notes: CandidateNote[];
  stages: Array<{
    id: string;
    fromStage: string | null;
    toStage: string;
    note: string | null;
    createdAt: string;
  }>;
  activities: Array<{ id: string; action: string; createdAt: string }>;
};
type ResumeDocument = {
  id: string;
  fileName: string;
  mimeType: string;
  textContent: string | null;
  parsedData: Record<string, unknown> | null;
};
type OtherJobMatch = {
  id: string;
  title: string;
  department: string | null;
  location: string | null;
  experienceMin: number | null;
  matchedRequiredSkills: string[];
  missingRequiredSkills: string[];
  matchedPreferredSkills: string[];
  skillsCoverage: number | null;
  experienceStatus:
    "not documented" | "meets stated minimum" | "below stated minimum";
};

function highlightEvidenceText(text: string, excerpts: string[]) {
  const terms = [
    ...new Set(
      excerpts
        .map((excerpt) => excerpt.trim())
        .filter((excerpt) => excerpt.length >= 5),
    ),
  ].sort((a, b) => b.length - a.length);
  if (!terms.length) return text;
  const escapeRegExp = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
  const matches = new Set(terms.map((term) => term.toLocaleLowerCase()));
  return text.split(pattern).map((part, index) =>
    matches.has(part.toLocaleLowerCase()) ? (
      <mark
        key={`${index}-${part}`}
        className="rounded bg-yellow-100 px-0.5 text-ink"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export default function CandidateDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const queryClient = useQueryClient();
  const {
    data: candidate,
    isLoading,
    isError,
    refetch,
  } = useQuery<Candidate>({
    queryKey: ["candidate", id],
    queryFn: () => api.get<Candidate>(`/candidates/${id}`).then((r) => r.data),
    enabled: Boolean(id),
  });
  useEffect(() => {
    if (
      candidate?.resumes.length &&
      (!selectedResumeId ||
        !candidate.resumes.some((resume) => resume.id === selectedResumeId))
    )
      setSelectedResumeId(candidate.resumes[0].id);
  }, [candidate, selectedResumeId]);
  useEffect(() => {
    setNoteDraft(
      id ? (sessionStorage.getItem(`otech_note_draft:${id}`) ?? "") : "",
    );
  }, [id]);
  const noteMutation = useMutation({
    mutationFn: () =>
      api.post(`/candidates/${id}/notes`, { content: noteDraft.trim() }),
    onSuccess: async () => {
      sessionStorage.removeItem(`otech_note_draft:${id}`);
      setNoteDraft("");
      await queryClient.invalidateQueries({ queryKey: ["candidate", id] });
    },
  });
  const savedMutation = useMutation({
    mutationFn: (isSaved: boolean) =>
      api.patch(`/candidates/${id}/saved`, { isSaved }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["candidate", id] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]);
    },
  });
  const deleteCandidateMutation = useMutation({
    mutationFn: () => api.delete(`/candidates/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["candidates"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      navigate("/candidates");
    },
  });
  const deleteResumeMutation = useMutation({
    mutationFn: (resumeId: string) => api.delete(`/resumes/${resumeId}`),
    onSuccess: async (_result, resumeId) => {
      if (selectedResumeId === resumeId) {
        setSelectedResumeId("");
        setPreviewUrl("");
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["candidate", id] }),
        queryClient.invalidateQueries({ queryKey: ["resumes-library"] }),
        queryClient.invalidateQueries({ queryKey: ["resume-batches"] }),
      ]);
    },
  });
  const otherMatches = useQuery<{ matches: OtherJobMatch[] }>({
    queryKey: ["candidate-other-job-matches", id],
    queryFn: () =>
      api
        .get<{ matches: OtherJobMatch[] }>(`/candidates/${id}/matches`)
        .then((r) => r.data),
    enabled: Boolean(id),
  });
  const { data: resume, isLoading: resumeLoading } = useQuery<ResumeDocument>({
    queryKey: ["resume-detail", selectedResumeId],
    queryFn: () =>
      api
        .get<ResumeDocument>(`/resumes/${selectedResumeId}`)
        .then((r) => r.data),
    enabled: Boolean(selectedResumeId),
  });
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    if (resume?.mimeType === "application/pdf") {
      void api
        .get<Blob>(`/resumes/${resume.id}/file`)
        .then((response) => {
          objectUrl = URL.createObjectURL(response.data);
          if (active) setPreviewUrl(objectUrl);
          else URL.revokeObjectURL(objectUrl);
        })
        .catch((error: unknown) =>
          setDownloadError(
            error instanceof Error
              ? error.message
              : "Could not preview this resume.",
          ),
        );
    } else setPreviewUrl("");
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [resume?.id, resume?.mimeType]);

  const downloadResume = async (resumeId: string, fileName: string) => {
    try {
      setDownloadError("");
      const response = await api.get<Blob>(`/resumes/${resumeId}/file`);
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : "Resume download failed.",
      );
    }
  };

  const selectedResume = candidate?.resumes.find(
    (item) => item.id === selectedResumeId,
  );
  const selectedResumeEvidence = useMemo(
    () =>
      candidate && selectedResume
        ? (candidate.evaluations
            .find((evaluation) => evaluation.resumeId === selectedResume.id)
            ?.evidence.map((item) => item.excerpt)
            .filter((item): item is string => Boolean(item)) ?? [])
        : [],
    [candidate, selectedResume],
  );

  if (isLoading) return <div className="card h-80 animate-pulse" />;
  if (isError || !candidate)
    return (
      <section className="card">
        <p className="text-sm text-muted">Candidate not found.</p>
        <button
          onClick={() => void refetch()}
          className="text-sm text-accent mt-2"
        >
          Retry
        </button>
      </section>
    );
  const score = candidate.evaluations[0];
  return (
    <div className="space-y-5">
      <Link
        to="/candidates"
        className="inline-flex gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" />
        Candidates
      </Link>
      <section className="card">
        <div className="flex flex-col sm:flex-row sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">
              {candidate.fullName || "Name not found"}
            </h1>
            <p className="text-sm text-muted mt-1">
              {[
                candidate.currentTitle,
                candidate.currentCompany,
                candidate.location,
              ]
                .filter(Boolean)
                .join(" · ") || "Profile details not found"}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                type="button"
                onClick={() => savedMutation.mutate(!candidate.isSaved)}
                disabled={savedMutation.isPending}
                className="btn-secondary"
              >
                <BookmarkCheck className="w-4 h-4" />
                {savedMutation.isPending
                  ? "Saving…"
                  : candidate.isSaved
                    ? "Saved candidate"
                    : "Save candidate"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete the profile for ${candidate.fullName || "this candidate"}? Resume files remain in Resume Intelligence so you can delete them separately.`,
                    )
                  )
                    deleteCandidateMutation.mutate();
                }}
                disabled={deleteCandidateMutation.isPending}
                className="btn-secondary text-red-600"
              >
                <Trash2 className="w-4 h-4" />
                {deleteCandidateMutation.isPending
                  ? "Deleting…"
                  : "Delete profile"}
              </button>
            </div>
            {savedMutation.isError && (
              <p className="text-xs text-red-600 mt-2">
                Could not update saved status.
              </p>
            )}
            {deleteCandidateMutation.isError && (
              <p className="text-xs text-red-600 mt-2">
                {deleteCandidateMutation.error instanceof Error
                  ? deleteCandidateMutation.error.message
                  : "Could not delete profile."}
              </p>
            )}
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-muted">Current stage</p>
            <p className="text-sm font-medium">
              {candidate.stage.replace(/_/g, " ")}
            </p>
            <p className="text-xs text-muted mt-2">
              Latest evaluated role match
            </p>
            <p className="text-2xl font-semibold num">
              {score?.score == null ? "Not found" : `${score.score}%`}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 text-sm">
          <div>
            <p className="text-xs text-muted">Email</p>
            <p>{candidate.email || "Not found"}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Phone</p>
            <p>{candidate.phone || "Not found"}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Experience</p>
            <p>
              {candidate.totalExperienceYears == null
                ? "Not found"
                : `${candidate.totalExperienceYears} years`}
            </p>
          </div>
        </div>
        {candidate.summary && (
          <p className="text-sm text-muted leading-6 mt-4">
            {candidate.summary}
          </p>
        )}
      </section>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card">
          <h2 className="font-semibold mb-3">Skills</h2>
          {candidate.skills.length ? (
            <div className="flex flex-wrap gap-2">
              {candidate.skills.map((skill) => (
                <span
                  key={skill.id}
                  className="px-2 py-1 rounded bg-tint text-xs"
                >
                  {skill.name}
                  {skill.years ? ` · ${skill.years}y` : ""}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              No parsed skills are available.
            </p>
          )}
        </section>
        <section className="card">
          <h2 className="font-semibold mb-3">Resumes</h2>
          {downloadError && (
            <p className="text-xs text-red-600 mb-2" role="alert">
              {downloadError}
            </p>
          )}
          {deleteResumeMutation.isError && (
            <p className="text-xs text-red-600 mb-2" role="alert">
              {deleteResumeMutation.error instanceof Error
                ? deleteResumeMutation.error.message
                : "Could not delete resume."}
            </p>
          )}
          {candidate.resumes.length ? (
            <div className="space-y-2">
              {candidate.resumes.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 border-b border-hairline pb-2 last:border-0 ${selectedResumeId === item.id ? "bg-tint rounded px-2" : ""}`}
                >
                  <button
                    onClick={() => setSelectedResumeId(item.id)}
                    className="flex min-w-0 items-center gap-2 py-1 text-left"
                    aria-pressed={selectedResumeId === item.id}
                  >
                    <FileText className="w-4 h-4 text-muted shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm truncate">
                        {item.fileName}
                      </span>
                      <span className="block text-xs text-muted">
                        {item.status} ·{" "}
                        {item.score == null ? "Unscored" : `${item.score}%`}
                      </span>
                    </span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedResumeId(item.id)}
                      className="text-muted"
                      aria-label={`View ${item.fileName}`}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadResume(item.id, item.fileName)
                      }
                      className="text-accent"
                      aria-label={`Download ${item.fileName}`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(`Permanently delete ${item.fileName}?`)
                        )
                          deleteResumeMutation.mutate(item.id);
                      }}
                      disabled={deleteResumeMutation.isPending}
                      className="text-red-600 disabled:opacity-40"
                      aria-label={`Delete ${item.fileName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No resume attached.</p>
          )}
        </section>
      </div>

      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">Potential matches in other jobs</h2>
            <p className="text-xs text-muted mt-1">
              Based only on documented skills and stated minimum experience.
              This is a discovery aid, not an evaluation or hiring
              recommendation.
            </p>
          </div>
          <span className="text-xs text-muted">
            {otherMatches.data?.matches.length ?? 0} roles
          </span>
        </div>
        {otherMatches.isLoading ? (
          <div className="h-24 bg-tint rounded animate-pulse mt-3" />
        ) : otherMatches.isError ? (
          <p className="text-sm text-muted mt-3">
            Other role matches could not be loaded.
          </p>
        ) : otherMatches.data?.matches.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
            {otherMatches.data.matches.map((match) => (
              <article
                key={match.id}
                className="border border-hairline rounded-md p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/jobs/${match.id}`}
                      className="text-sm font-medium hover:text-accent"
                    >
                      {match.title}
                    </Link>
                    <p className="text-xs text-muted mt-1">
                      {[match.department, match.location]
                        .filter(Boolean)
                        .join(" · ") || "Role details not provided"}
                    </p>
                  </div>
                  <span className="num text-xs font-semibold">
                    {match.skillsCoverage == null
                      ? "Skills n/a"
                      : `${match.skillsCoverage}% skills`}
                  </span>
                </div>
                <p className="text-xs text-muted mt-2">
                  Experience: {match.experienceStatus}
                </p>
                {match.matchedRequiredSkills.length > 0 && (
                  <p className="text-xs mt-2">
                    Documented required skills:{" "}
                    {match.matchedRequiredSkills.join(", ")}
                  </p>
                )}
                {match.missingRequiredSkills.length > 0 && (
                  <p className="text-xs text-muted mt-1">
                    Not documented: {match.missingRequiredSkills.join(", ")}
                  </p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted mt-3">
            No unevaluated active roles have matching requirements yet.
          </p>
        )}
      </section>

      {selectedResume && (
        <section className="card">
          <div className="flex flex-wrap justify-between gap-2 mb-4">
            <div>
              <h2 className="font-semibold">Resume viewer</h2>
              <p className="text-xs text-muted mt-1">
                Parsed facts and original document for {selectedResume.fileName}
                .
              </p>
            </div>
            <button
              onClick={() =>
                void downloadResume(selectedResume.id, selectedResume.fileName)
              }
              className="btn-secondary"
            >
              <Download className="w-4 h-4" />
              Download original
            </button>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium mb-2">Parsed information</h3>
              {resumeLoading ? (
                <div className="h-48 animate-pulse rounded bg-tint" />
              ) : (
                <>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        "fullName",
                        "email",
                        "phone",
                        "currentTitle",
                        "currentCompany",
                        "experienceYears",
                      ] as const
                    ).map((field) => (
                      <div
                        key={field}
                        className="rounded border border-hairline p-2"
                      >
                        <dt className="text-[11px] uppercase text-muted">
                          {field.replace(/([A-Z])/g, " $1")}
                        </dt>
                        <dd className="text-sm mt-1 break-words">
                          {resume?.parsedData?.[field] == null ||
                          resume.parsedData[field] === ""
                            ? "Not found"
                            : String(resume.parsedData[field])}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3">
                    <p className="text-xs font-medium text-muted mb-1">
                      Extracted text
                    </p>
                    <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap break-words rounded border border-hairline bg-tint p-3 text-xs leading-5">
                      {resume?.textContent
                        ? highlightEvidenceText(
                            resume.textContent,
                            selectedResumeEvidence,
                          )
                        : "No text was extracted from this document."}
                    </pre>
                    {selectedResumeEvidence.length > 0 && (
                      <p className="text-[11px] text-muted mt-2">
                        Yellow highlights mark excerpts used as evidence in the
                        evaluation for this resume.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium mb-2">
                Original document with evidence overlays
              </h3>
              {resume?.mimeType === "application/pdf" && previewUrl ? (
                <PdfEvidenceViewer
                  sourceUrl={previewUrl}
                  fileName={selectedResume.fileName}
                  evidence={selectedResumeEvidence}
                  onDownload={() =>
                    void downloadResume(
                      selectedResume.id,
                      selectedResume.fileName,
                    )
                  }
                />
              ) : (
                <div className="grid min-h-56 place-items-center rounded border border-hairline bg-tint p-5 text-center">
                  <div>
                    <FileText className="w-8 h-8 mx-auto text-muted mb-2" />
                    <p className="text-sm">
                      {resume?.mimeType === "application/pdf"
                        ? "Preparing PDF preview…"
                        : "In-browser preview is not available for this file type."}
                    </p>
                    <button
                      onClick={() =>
                        void downloadResume(
                          selectedResume.id,
                          selectedResume.fileName,
                        )
                      }
                      className="text-sm text-accent mt-2"
                    >
                      Download to view
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {score && (
        <section className="card">
          <h2 className="font-semibold mb-1">Why this score?</h2>
          <p className="text-xs text-muted mb-4">
            Scores support human review. They do not decide outcomes.
          </p>
          <div className="space-y-3">
            {[
              ["Required skills", score.requiredSkillsScore],
              ["Relevant experience", score.experienceScore],
              ["Project relevance", score.projectScore],
              ["Preferred skills", score.preferredSkillsScore],
              ["Education", score.educationScore],
            ].map(([label, value]) => (
              <div key={label as string}>
                <div className="flex justify-between text-sm mb-1">
                  <span>{label as string}</span>
                  <span className="num">
                    {value == null
                      ? "Not found"
                      : `${Math.round(value as number)}%`}
                  </span>
                </div>
                <div className="h-1.5 bg-tint rounded overflow-hidden">
                  <div
                    className="h-full bg-accent rounded"
                    style={{
                      width: `${Math.min(100, Math.max(0, Number(value ?? 0)))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
            <div>
              <h3 className="text-sm font-medium mb-2">Matched requirements</h3>
              <ul className="text-sm text-muted list-disc pl-5">
                {score.matchedRequirements.length ? (
                  score.matchedRequirements.map((item) => (
                    <li key={item}>{item}</li>
                  ))
                ) : (
                  <li>None documented</li>
                )}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-medium mb-2">
                Undocumented requirements
              </h3>
              <ul className="text-sm text-muted list-disc pl-5">
                {score.undocumentedRequirements.length ? (
                  score.undocumentedRequirements.map((item) => (
                    <li key={item}>{item}</li>
                  ))
                ) : (
                  <li>None</li>
                )}
              </ul>
            </div>
          </div>
          {score.verifyInInterview.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-medium mb-2">Verify in interview</h3>
              <ul className="text-sm text-muted list-disc pl-5">
                {score.verifyInInterview.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {score.evidence.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-medium mb-2">Evidence</h3>
              <div className="space-y-2">
                {score.evidence.map((item) => (
                  <div
                    key={item.id}
                    className="border border-hairline rounded p-3"
                  >
                    <p className="text-xs uppercase text-muted">
                      {item.category.replace(/_/g, " ")}
                    </p>
                    <p className="text-sm mt-1">{item.claim}</p>
                    {item.excerpt && (
                      <p className="text-xs text-muted mt-1">
                        “{item.excerpt}”
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      <section className="card">
        <h2 className="font-semibold mb-3">Recruiter notes</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            noteMutation.mutate();
          }}
          className="space-y-2"
        >
          <label className="block text-xs text-muted">
            Private workspace note
            <textarea
              value={noteDraft}
              onChange={(event) => {
                setNoteDraft(event.target.value);
                sessionStorage.setItem(
                  `otech_note_draft:${id}`,
                  event.target.value,
                );
              }}
              rows={3}
              maxLength={5000}
              className="input-base mt-1"
              placeholder="Record interview observations or follow-up context…"
            />
          </label>
          {noteDraft.trim() && (
            <p className="text-[11px] text-muted">
              Draft saved in this browser tab. It is not shared until you add
              the note.
            </p>
          )}
          {noteMutation.isError && (
            <p role="alert" className="text-xs text-red-600">
              {noteMutation.error instanceof Error
                ? noteMutation.error.message
                : "Could not save note."}
            </p>
          )}
          <button
            className="btn-secondary"
            disabled={noteMutation.isPending || !noteDraft.trim()}
          >
            {noteMutation.isPending ? "Saving…" : "Add note"}
          </button>
        </form>
        <div className="mt-4 space-y-3">
          {candidate.notes.length ? (
            candidate.notes.map((note) => (
              <article key={note.id} className="border-t border-hairline pt-3">
                <p className="text-sm whitespace-pre-wrap">{note.content}</p>
                <time
                  className="text-xs text-muted"
                  title={new Date(note.createdAt).toLocaleString()}
                >
                  {new Date(note.createdAt).toLocaleDateString()}
                </time>
              </article>
            ))
          ) : (
            <p className="text-xs text-muted">No recruiter notes yet.</p>
          )}
        </div>
      </section>
      <section className="card">
        <h2 className="font-semibold mb-3">Stage history</h2>
        {candidate.stages.length ? (
          <ol className="space-y-3">
            {candidate.stages.map((item) => (
              <li key={item.id} className="border-l-2 border-hairline pl-3">
                <p className="text-sm">
                  {item.fromStage
                    ? `${item.fromStage.replace(/_/g, " ")} → `
                    : ""}
                  {item.toStage.replace(/_/g, " ")}
                </p>
                {item.note && <p className="text-xs text-muted">{item.note}</p>}
                <time className="text-xs text-muted">
                  {new Date(item.createdAt).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">No stage changes recorded.</p>
        )}
      </section>
    </div>
  );
}
