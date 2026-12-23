import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ClipboardList, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useUnsavedChanges } from "@/hooks/unsavedChanges";
import { useFocusTrap } from "@/hooks/useFocusTrap";

type Candidate = { id: string; fullName: string | null; jobId?: string | null };
type Job = { id: string; title: string };
type Interview = {
  id: string;
  candidate: { id: string; fullName: string | null; email: string | null };
  job: { id: string; title: string } | null;
  type: string;
  status: string;
  scheduledAt: string;
  durationMin: number;
  interviewer?: string | null;
  notes?: string | null;
  scorecard?: Record<string, number> | null;
  questions: Array<{
    id: string;
    category: string;
    question: string;
    hint?: string | null;
  }>;
};

export default function InterviewsPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const createDialogRef = useRef<HTMLElement>(null);
  const reviewDialogRef = useRef<HTMLElement>(null);
  const createBaseline = useRef("");
  const reviewBaseline = useRef("");
  useFocusTrap(createDialogRef, createOpen);
  const [candidateId, setCandidateId] = useState("");
  const [jobId, setJobId] = useState("");
  const [type, setType] = useState("TECHNICAL");
  const [scheduledAt, setScheduledAt] = useState("");
  const [interviewer, setInterviewer] = useState("");
  const [questionJobId, setQuestionJobId] = useState("");
  const [questions, setQuestions] = useState<
    Array<{ category: string; question: string; hint?: string | null }>
  >([]);
  const [questionMode, setQuestionMode] = useState("");
  const [reviewing, setReviewing] = useState<Interview | null>(null);
  useFocusTrap(reviewDialogRef, Boolean(reviewing));
  const [reviewNotes, setReviewNotes] = useState("");
  const [ratings, setRatings] = useState<Record<string, number>>({
    technical: 3,
    problemSolving: 3,
    communication: 3,
    projectUnderstanding: 3,
    roleSuitability: 3,
  });
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery<{
    interviews: Interview[];
  }>({
    queryKey: ["interviews"],
    queryFn: () =>
      api.get<{ interviews: Interview[] }>("/interviews").then((r) => r.data),
  });
  const jobs = useQuery<{ jobs: Job[] }>({
    queryKey: ["jobs-for-interviews"],
    queryFn: () =>
      api.get<{ jobs: Job[] }>("/jobs?page=1&pageSize=100").then((r) => r.data),
  });
  const candidates = useQuery<{ candidates: Candidate[] }>({
    queryKey: ["candidates-for-interviews"],
    queryFn: () =>
      api
        .get<{ candidates: Candidate[] }>("/candidates?page=1&pageSize=100")
        .then((r) => r.data),
  });
  const createMutation = useMutation({
    mutationFn: () =>
      api.post("/interviews", {
        candidateId,
        jobId,
        type,
        scheduledAt: new Date(scheduledAt).toISOString(),
        interviewer: interviewer || undefined,
      }),
    onSuccess: async () => {
      setCreateOpen(false);
      setCandidateId("");
      setJobId("");
      setScheduledAt("");
      setInterviewer("");
      await queryClient.invalidateQueries({ queryKey: ["interviews"] });
      await queryClient.invalidateQueries({ queryKey: ["candidates"] });
    },
  });
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      status,
      notes,
      scorecard,
    }: {
      id: string;
      status: string;
      notes?: string;
      scorecard?: Record<string, number>;
    }) => api.patch(`/interviews/${id}`, { status, notes, scorecard }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["interviews"] });
      setReviewing(null);
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/interviews/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["interviews"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
  const deleteInterview = (interview: Interview) => {
    if (
      window.confirm(
        `Delete the interview for ${interview.candidate.fullName || "this candidate"} on ${new Date(interview.scheduledAt).toLocaleString()}? This cannot be undone.`,
      )
    )
      deleteMutation.mutate(interview.id);
  };
  const questionsMutation = useMutation({
    mutationFn: () =>
      api.post<{
        questions: Array<{
          category: string;
          question: string;
          hint?: string | null;
        }>;
        mode: string;
      }>("/interviews/generate-questions", { jobId: questionJobId, count: 6 }),
    onSuccess: (result) => {
      setQuestions(result.data.questions);
      setQuestionMode(result.data.mode);
    },
  });
  const createSnapshot = JSON.stringify({
    candidateId,
    jobId,
    type,
    scheduledAt,
    interviewer,
  });
  const reviewSnapshot = JSON.stringify({ reviewNotes, ratings });
  useUnsavedChanges(
    "interview-forms",
    (createOpen &&
      Boolean(createBaseline.current) &&
      createSnapshot !== createBaseline.current) ||
      (Boolean(reviewing) &&
        Boolean(reviewBaseline.current) &&
        reviewSnapshot !== reviewBaseline.current),
  );
  const openCreateDialog = () => {
    createBaseline.current = createSnapshot;
    setCreateOpen(true);
  };
  const openReviewDialog = (interview: Interview) => {
    const nextNotes = interview.notes ?? "";
    const nextRatings = {
      technical: interview.scorecard?.technical ?? 3,
      problemSolving: interview.scorecard?.problemSolving ?? 3,
      communication: interview.scorecard?.communication ?? 3,
      projectUnderstanding: interview.scorecard?.projectUnderstanding ?? 3,
      roleSuitability: interview.scorecard?.roleSuitability ?? 3,
    };
    reviewBaseline.current = JSON.stringify({
      reviewNotes: nextNotes,
      ratings: nextRatings,
    });
    setReviewing(interview);
    setReviewNotes(nextNotes);
    setRatings(nextRatings);
  };

  const interviews = data?.interviews ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Interviews</h1>
          <p className="text-sm text-muted mt-1">
            Plan interviews and prepare consistent, job-related questions.
          </p>
        </div>
        <button onClick={openCreateDialog} className="btn-primary">
          <Plus className="w-4 h-4" />
          Schedule interview
        </button>
      </div>
      {deleteMutation.isError && (
        <p role="alert" className="text-xs text-red-600">
          {deleteMutation.error instanceof Error
            ? deleteMutation.error.message
            : "Could not delete interview."}
        </p>
      )}
      {isLoading ? (
        <div className="card h-56 animate-pulse" />
      ) : isError ? (
        <div className="card">
          <p className="text-sm text-muted">Interviews could not be loaded.</p>
          <button
            onClick={() => void refetch()}
            className="text-sm text-accent mt-2"
          >
            Retry
          </button>
        </div>
      ) : (
        <section className="card">
          <div className="overflow-x-auto">
            <table className="table-base mobile-stack min-w-[720px]">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Role</th>
                  <th>Schedule</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {interviews.length ? (
                  interviews.map((interview) => (
                    <tr key={interview.id}>
                      <td data-label="Candidate" data-mobile-full="true">
                        <span className="font-medium">
                          {interview.candidate.fullName || "Name not found"}
                        </span>
                        <span className="block text-xs text-muted">
                          {interview.candidate.email || "Email not found"}
                        </span>
                      </td>
                      <td data-label="Role">
                        {interview.job?.title ?? "Role not found"}
                      </td>
                      <td data-label="Schedule" className="text-sm text-muted">
                        {new Date(interview.scheduledAt).toLocaleString()}
                        <span className="block text-xs">
                          {interview.durationMin} min
                          {interview.interviewer
                            ? ` · ${interview.interviewer}`
                            : ""}
                        </span>
                      </td>
                      <td data-label="Type" className="text-xs">
                        {interview.type.replace("_", " ")}
                      </td>
                      <td data-label="Status">
                        <span className="text-xs bg-tint rounded px-2 py-1">
                          {interview.status.replace("_", " ")}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="flex flex-col items-start gap-2">
                          <button
                            onClick={() => openReviewDialog(interview)}
                            className="text-xs text-accent"
                          >
                            Review scorecard
                          </button>
                          {interview.status === "SCHEDULED" && (
                            <button
                              onClick={() =>
                                updateMutation.mutate({
                                  id: interview.id,
                                  status: "COMPLETED",
                                  notes: interview.notes ?? undefined,
                                  scorecard: interview.scorecard ?? undefined,
                                })
                              }
                              className="text-xs text-muted"
                            >
                              Mark complete
                            </button>
                          )}
                          <button
                            onClick={() => deleteInterview(interview)}
                            disabled={deleteMutation.isPending}
                            className="text-xs text-red-600 inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="text-center py-10 text-sm text-muted"
                    >
                      No interviews scheduled yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="card">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList className="w-4 h-4 text-muted" />
          <h2 className="font-semibold">Interview question builder</h2>
        </div>
        <p className="text-xs text-muted mb-3">
          Generate questions using a job description and its required skills.
          Review questions before using them.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={questionJobId}
            onChange={(e) => setQuestionJobId(e.target.value)}
            className="input-base"
          >
            <option value="">Choose a job</option>
            {(jobs.data?.jobs ?? []).map((job) => (
              <option key={job.id} value={job.id}>
                {job.title}
              </option>
            ))}
          </select>
          <button
            onClick={() => questionsMutation.mutate()}
            disabled={!questionJobId || questionsMutation.isPending}
            className="btn-secondary"
          >
            {questionsMutation.isPending ? "Generating…" : "Generate questions"}
          </button>
        </div>
        {questionsMutation.isError && (
          <p className="text-sm text-red-600 mt-2">
            {questionsMutation.error instanceof Error
              ? questionsMutation.error.message
              : "Question generation failed."}
          </p>
        )}
        {questions.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-muted mb-2">
              Mode:{" "}
              {questionMode === "manual" ? "Manual fallback" : "AI-assisted"}
            </p>
            <ol className="space-y-3">
              {questions.map((question, index) => (
                <li
                  key={`${index}-${question.question}`}
                  className="border border-hairline rounded p-3"
                >
                  <p className="text-[11px] uppercase text-muted">
                    {question.category}
                  </p>
                  <p className="text-sm font-medium mt-1">
                    {question.question}
                  </p>
                  {question.hint && (
                    <p className="text-xs text-muted mt-1">
                      Follow-up: {question.hint}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {reviewing && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 p-3 grid place-items-center overflow-y-auto"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReviewing(null);
          }}
        >
          <section
            className="bg-white rounded-lg border border-hairline p-5 w-full max-w-xl my-6"
            ref={reviewDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-interview-title"
          >
            <h2 id="review-interview-title" className="font-semibold text-lg">
              Interview scorecard
            </h2>
            <p className="text-xs text-muted mt-1">
              {reviewing.candidate.fullName || "Candidate"} ·{" "}
              {reviewing.job?.title ?? "Role not linked"}
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                updateMutation.mutate({
                  id: reviewing.id,
                  status: reviewing.status,
                  notes: reviewNotes,
                  scorecard: ratings,
                });
              }}
              className="space-y-4 mt-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ["technical", "Technical"],
                  ["problemSolving", "Problem solving"],
                  ["communication", "Communication"],
                  ["projectUnderstanding", "Project understanding"],
                  ["roleSuitability", "Role suitability"],
                ].map(([key, label]) => (
                  <label key={key} className="text-xs text-muted">
                    {label}
                    <select
                      className="input-base mt-1"
                      value={ratings[key]}
                      onChange={(event) =>
                        setRatings((old) => ({
                          ...old,
                          [key]: Number(event.target.value),
                        }))
                      }
                    >
                      {[1, 2, 3, 4, 5].map((rating) => (
                        <option key={rating} value={rating}>
                          {rating} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <label className="block text-xs text-muted">
                Interview notes
                <textarea
                  rows={5}
                  maxLength={5000}
                  value={reviewNotes}
                  onChange={(event) => setReviewNotes(event.target.value)}
                  className="input-base mt-1"
                  placeholder="Evidence-based observations and follow-up items"
                />
              </label>
              {updateMutation.isError && (
                <p role="alert" className="text-xs text-red-600">
                  {updateMutation.error instanceof Error
                    ? updateMutation.error.message
                    : "Could not save scorecard."}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewing(null)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  disabled={updateMutation.isPending}
                  className="btn-primary"
                >
                  {updateMutation.isPending ? "Saving…" : "Save scorecard"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {createOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 p-3 grid place-items-center"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCreateOpen(false);
          }}
        >
          <section
            className="bg-white rounded-lg border border-hairline p-5 w-full max-w-lg"
            ref={createDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Schedule interview"
          >
            <h2 className="font-semibold text-lg mb-4">Schedule interview</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                createMutation.mutate();
              }}
              className="space-y-3"
            >
              <label className="block text-xs text-muted">
                Candidate
                <select
                  required
                  value={candidateId}
                  onChange={(e) => setCandidateId(e.target.value)}
                  className="input-base mt-1"
                >
                  <option value="">Select candidate</option>
                  {(candidates.data?.candidates ?? []).map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.fullName || "Name not found"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-muted">
                Job
                <select
                  required
                  value={jobId}
                  onChange={(e) => setJobId(e.target.value)}
                  className="input-base mt-1"
                >
                  <option value="">Select job</option>
                  {(jobs.data?.jobs ?? []).map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs text-muted">
                  Interview type
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="input-base mt-1"
                  >
                    <option value="TECHNICAL">Technical</option>
                    <option value="HR">HR</option>
                    <option value="MANAGERIAL">Managerial</option>
                    <option value="PANEL">Panel</option>
                    <option value="SCREENING">Screening</option>
                  </select>
                </label>
                <label className="block text-xs text-muted">
                  Date and time
                  <input
                    required
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="input-base mt-1"
                  />
                </label>
              </div>
              <label className="block text-xs text-muted">
                Interviewer
                <input
                  value={interviewer}
                  onChange={(e) => setInterviewer(e.target.value)}
                  className="input-base mt-1"
                />
              </label>
              {createMutation.isError && (
                <p className="text-sm text-red-600">
                  {createMutation.error instanceof Error
                    ? createMutation.error.message
                    : "Could not schedule interview."}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    createMutation.isPending ||
                    !scheduledAt ||
                    new Date(scheduledAt) <= new Date()
                  }
                  className="btn-primary"
                >
                  {createMutation.isPending ? "Saving…" : "Schedule"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
