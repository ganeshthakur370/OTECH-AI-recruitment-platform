import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Upload, Pencil, SearchCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useUnsavedChanges } from "@/hooks/unsavedChanges";

type Job = {
  id: string;
  title: string;
  description: string;
  status: string;
  department?: string | null;
  location?: string | null;
  employmentType?: string | null;
  experienceMin?: number | null;
  experienceMax?: number | null;
  createdAt: string;
  candidates: Array<{
    id: string;
    fullName: string | null;
    email: string | null;
    stage: string;
    score: number | null;
    createdAt: string;
  }>;
  requirements?: {
    requiredSkills: string[];
    preferredSkills: string[];
    minExperience?: number | null;
    maxExperience?: number | null;
    education?: string | null;
    responsibilities: string[];
    certifications: string[];
  } | null;
  evaluations: Array<{ score: number }>;
  scoreProfiles?: Array<{
    jobId: string | null;
    requiredSkillsWeight: number;
    experienceWeight: number;
    projectWeight: number;
    preferredSkillsWeight: number;
    educationWeight: number;
  }>;
};
type EditForm = {
  title: string;
  description: string;
  department: string;
  location: string;
  employmentType: string;
  experienceMin: string;
  experienceMax: string;
};
type RequirementForm = {
  requiredSkills: string;
  preferredSkills: string;
  minExperience: string;
  maxExperience: string;
  education: string;
  responsibilities: string;
  certifications: string;
};
type JobAnalysis = { quality: number; issues: string[] };
type JobAnalytics = {
  totalCandidates: number;
  evaluationCount: number;
  averageScore: number;
  stageDistribution: Record<string, number>;
  scoreDistribution: Array<{ range: string; count: number }>;
};
const splitLines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);

export default function JobDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [weights, setWeights] = useState({
    requiredSkillsWeight: 40,
    experienceWeight: 25,
    projectWeight: 20,
    preferredSkillsWeight: 10,
    educationWeight: 5,
  });
  const [editOpen, setEditOpen] = useState(false);
  const editDialogRef = useRef<HTMLElement>(null);
  const editBaseline = useRef("");
  const requirementsBaseline = useRef("");
  const weightsBaseline = useRef("");
  useFocusTrap(editDialogRef, editOpen);
  const [editForm, setEditForm] = useState<EditForm>({
    title: "",
    description: "",
    department: "",
    location: "",
    employmentType: "",
    experienceMin: "",
    experienceMax: "",
  });
  const [requirementForm, setRequirementForm] = useState<RequirementForm>({
    requiredSkills: "",
    preferredSkills: "",
    minExperience: "",
    maxExperience: "",
    education: "",
    responsibilities: "",
    certifications: "",
  });
  const [requirementsOpen, setRequirementsOpen] = useState(false);
  const {
    data: job,
    isLoading,
    isError,
    refetch,
  } = useQuery<Job>({
    queryKey: ["job", id],
    queryFn: () => api.get<Job>(`/jobs/${id}`).then((r) => r.data),
    enabled: Boolean(id),
  });
  const { data: jobAnalytics } = useQuery<JobAnalytics>({
    queryKey: ["job-analytics", id],
    queryFn: () =>
      api.get<JobAnalytics>(`/analytics/job/${id}`).then((r) => r.data),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (!job) return;
    const nextEditForm = {
      title: job.title,
      description: job.description,
      department: job.department ?? "",
      location: job.location ?? "",
      employmentType: job.employmentType ?? "",
      experienceMin: job.experienceMin == null ? "" : String(job.experienceMin),
      experienceMax: job.experienceMax == null ? "" : String(job.experienceMax),
    };
    const nextRequirementForm = {
      requiredSkills: (job.requirements?.requiredSkills ?? []).join("\n"),
      preferredSkills: (job.requirements?.preferredSkills ?? []).join("\n"),
      minExperience:
        job.requirements?.minExperience == null
          ? ""
          : String(job.requirements.minExperience),
      maxExperience:
        job.requirements?.maxExperience == null
          ? ""
          : String(job.requirements.maxExperience),
      education: job.requirements?.education ?? "",
      responsibilities: (job.requirements?.responsibilities ?? []).join("\n"),
      certifications: (job.requirements?.certifications ?? []).join("\n"),
    };
    const saved = job.scoreProfiles?.find((profile) => profile.jobId === id);
    const nextWeights = saved
      ? {
          requiredSkillsWeight: saved.requiredSkillsWeight,
          experienceWeight: saved.experienceWeight,
          projectWeight: saved.projectWeight,
          preferredSkillsWeight: saved.preferredSkillsWeight,
          educationWeight: saved.educationWeight,
        }
      : {
          requiredSkillsWeight: 40,
          experienceWeight: 25,
          projectWeight: 20,
          preferredSkillsWeight: 10,
          educationWeight: 5,
        };
    setEditForm(nextEditForm);
    editBaseline.current = JSON.stringify(nextEditForm);
    setRequirementForm(nextRequirementForm);
    requirementsBaseline.current = JSON.stringify(nextRequirementForm);
    setWeights(nextWeights);
    weightsBaseline.current = JSON.stringify(nextWeights);
  }, [job, id]);

  const invalidateJob = async () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["job", id] }),
      queryClient.invalidateQueries({ queryKey: ["jobs"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["active-jobs-preview"] }),
    ]);
  const weightsMutation = useMutation({
    mutationFn: () => api.post(`/profile/jobs/${id}/scoring-weights`, weights),
    onSuccess: async () => {
      weightsBaseline.current = JSON.stringify(weights);
      await invalidateJob();
    },
  });
  const statusMutation = useMutation({
    mutationFn: (status: string) => api.patch(`/jobs/${id}`, { status }),
    onSuccess: invalidateJob,
  });
  const updateMutation = useMutation({
    mutationFn: () =>
      api.patch(`/jobs/${id}`, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        department: editForm.department.trim() || null,
        location: editForm.location.trim() || null,
        employmentType: editForm.employmentType || null,
        experienceMin:
          editForm.experienceMin === "" ? null : Number(editForm.experienceMin),
        experienceMax:
          editForm.experienceMax === "" ? null : Number(editForm.experienceMax),
      }),
    onSuccess: async () => {
      editBaseline.current = JSON.stringify(editForm);
      await invalidateJob();
      setEditOpen(false);
    },
  });
  const requirementsMutation = useMutation({
    mutationFn: () =>
      api.patch(`/jobs/${id}/requirements`, {
        requiredSkills: splitLines(requirementForm.requiredSkills),
        preferredSkills: splitLines(requirementForm.preferredSkills),
        minExperience:
          requirementForm.minExperience === ""
            ? null
            : Number(requirementForm.minExperience),
        maxExperience:
          requirementForm.maxExperience === ""
            ? null
            : Number(requirementForm.maxExperience),
        education: requirementForm.education.trim() || null,
        responsibilities: splitLines(requirementForm.responsibilities),
        certifications: splitLines(requirementForm.certifications),
      }),
    onSuccess: async () => {
      requirementsBaseline.current = JSON.stringify(requirementForm);
      await invalidateJob();
      setRequirementsOpen(false);
    },
  });
  useUnsavedChanges(
    "job-detail-forms",
    (editOpen &&
      Boolean(editBaseline.current) &&
      JSON.stringify(editForm) !== editBaseline.current) ||
      (requirementsOpen &&
        Boolean(requirementsBaseline.current) &&
        JSON.stringify(requirementForm) !== requirementsBaseline.current) ||
      (Boolean(weightsBaseline.current) &&
        JSON.stringify(weights) !== weightsBaseline.current),
  );

  const analyzeMutation = useMutation({
    mutationFn: () =>
      api
        .post<JobAnalysis>("/ai/tool-call", {
          tool: "analyze_job",
          args: { jobId: id },
        })
        .then((response) => response.data),
  });

  if (isLoading) return <div className="card animate-pulse h-80" />;
  if (isError || !job)
    return (
      <section className="card">
        <p className="text-sm text-muted">
          Job not found or could not be loaded.
        </p>
        <button
          onClick={() => void refetch()}
          className="text-sm text-accent mt-3"
        >
          Retry
        </button>
      </section>
    );
  const weightTotal = Object.values(weights).reduce(
    (sum, value) => sum + value,
    0,
  );
  const averageScore = jobAnalytics?.evaluationCount
    ? jobAnalytics.averageScore
    : job.evaluations.length
      ? Math.round(
          job.evaluations.reduce((sum, item) => sum + item.score, 0) /
            job.evaluations.length,
        )
      : null;

  return (
    <div className="space-y-5">
      <Link
        to="/jobs"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" />
        All jobs
      </Link>
      <section className="card">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs px-2 py-1 rounded bg-tint">
                {job.status.replace("_", " ")}
              </span>
              <span className="text-xs text-muted">
                Created {new Date(job.createdAt).toLocaleDateString()}
              </span>
            </div>
            <h1 className="text-2xl font-semibold mt-2">{job.title}</h1>
            <p className="text-sm text-muted mt-1">
              {[
                job.department,
                job.location,
                job.employmentType?.replace("_", " "),
              ]
                .filter(Boolean)
                .join(" · ") || "Role details not specified"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate(`/resume-intelligence?jobId=${job.id}`)}
              className="btn-primary"
            >
              <Upload className="w-4 h-4" />
              Upload resumes
            </button>
            <button
              onClick={() => navigate(`/job-publishing?jobId=${job.id}`)}
              className="btn-secondary"
            >
              <FileText className="w-4 h-4" />
              Generate posting
            </button>
            <button
              onClick={() => {
                editBaseline.current = JSON.stringify(editForm);
                setEditOpen(true);
              }}
              className="btn-secondary"
            >
              <Pencil className="w-4 h-4" />
              Edit job
            </button>
            <button
              onClick={() => analyzeMutation.mutate()}
              disabled={analyzeMutation.isPending}
              className="btn-secondary"
            >
              <SearchCheck className="w-4 h-4" />
              {analyzeMutation.isPending ? "Analyzing…" : "Analyze job"}
            </button>
            <select
              aria-label="Update job status"
              className="input-base w-auto"
              value={job.status}
              onChange={(event) => statusMutation.mutate(event.target.value)}
              disabled={statusMutation.isPending}
            >
              <option value="DRAFT">Draft</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="CLOSED">Closed</option>
            </select>
            <button
              type="button"
              onClick={() =>
                statusMutation.mutate(
                  job.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                )
              }
              disabled={statusMutation.isPending}
              className="btn-secondary"
            >
              {job.status === "ACTIVE" ? "Make inactive" : "Make active"}
            </button>
          </div>
          {statusMutation.isError && (
            <p role="alert" className="text-xs text-red-600">
              {statusMutation.error instanceof Error
                ? statusMutation.error.message
                : "Could not update job status."}
            </p>
          )}
        </div>
        {analyzeMutation.data && (
          <div className="mt-4 rounded border border-hairline bg-tint p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">Job quality review</p>
              <p className="text-sm font-semibold num">
                {analyzeMutation.data.quality}/100
              </p>
            </div>
            {analyzeMutation.data.issues.length ? (
              <ul className="list-disc pl-5 mt-2 text-xs text-muted space-y-1">
                {analyzeMutation.data.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted mt-2">
                No obvious gaps found in the current job details.
              </p>
            )}
          </div>
        )}
        {analyzeMutation.isError && (
          <p className="text-xs text-red-600 mt-3">
            {analyzeMutation.error instanceof Error
              ? analyzeMutation.error.message
              : "Job analysis failed."}
          </p>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          <div className="border border-hairline rounded-md p-3">
            <p className="text-xs text-muted">Candidates</p>
            <p className="text-xl font-semibold num mt-1">
              {jobAnalytics?.totalCandidates ?? job.candidates.length}
            </p>
          </div>
          <div className="border border-hairline rounded-md p-3">
            <p className="text-xs text-muted">Evaluations</p>
            <p className="text-xl font-semibold num mt-1">
              {jobAnalytics?.evaluationCount ?? job.evaluations.length}
            </p>
          </div>
          <div className="border border-hairline rounded-md p-3">
            <p className="text-xs text-muted">Average match</p>
            <p className="text-xl font-semibold num mt-1">
              {averageScore === null ? "—" : `${averageScore}%`}
            </p>
          </div>
          <div className="border border-hairline rounded-md p-3">
            <p className="text-xs text-muted">Experience</p>
            <p className="text-xl font-semibold num mt-1">
              {job.experienceMin == null ? "—" : `${job.experienceMin}+ yrs`}
            </p>
          </div>
        </div>
      </section>
      <section className="card">
        <div className="flex flex-wrap justify-between gap-2">
          <div>
            <h2 className="font-semibold">Role pipeline analytics</h2>
            <p className="text-xs text-muted mt-1">
              Candidates are counted from direct job links and evaluations for
              this role.
            </p>
          </div>
          <Link to={`/candidates?jobId=${id}`} className="text-xs text-accent">
            View candidates
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-4">
          <div className="space-y-3">
            {Object.entries(jobAnalytics?.stageDistribution ?? {}).length ? (
              Object.entries(jobAnalytics?.stageDistribution ?? {}).map(
                ([stage, count]) => (
                  <div key={stage}>
                    <div className="flex justify-between text-sm gap-3">
                      <span className="text-muted">
                        {stage
                          .replace(/_/g, " ")
                          .toLowerCase()
                          .replace(/\b\w/g, (letter) => letter.toUpperCase())}
                      </span>
                      <span className="num">{count}</span>
                    </div>
                    <div className="h-1.5 bg-tint rounded-full mt-1 overflow-hidden">
                      <div
                        className="h-full bg-accent rounded-full"
                        style={{
                          width: `${jobAnalytics?.totalCandidates ? (count / jobAnalytics.totalCandidates) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ),
              )
            ) : (
              <p className="text-sm text-muted py-4">
                No candidate stage data for this role yet.
              </p>
            )}
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Match score distribution</p>
            {jobAnalytics?.scoreDistribution.some((item) => item.count > 0) ? (
              <div className="space-y-3">
                {jobAnalytics.scoreDistribution.map((item) => (
                  <div key={item.range}>
                    <div className="flex justify-between text-xs gap-3">
                      <span className="text-muted">{item.range}</span>
                      <span className="num">{item.count}</span>
                    </div>
                    <div className="h-1.5 bg-tint rounded-full mt-1 overflow-hidden">
                      <div
                        className="h-full bg-ink rounded-full"
                        style={{
                          width: `${jobAnalytics.evaluationCount ? (item.count / jobAnalytics.evaluationCount) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted py-4">
                Scores appear after resumes are evaluated for this role.
              </p>
            )}
          </div>
        </div>
      </section>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="card xl:col-span-2">
          <h2 className="font-semibold mb-2">Job description</h2>
          <p className="text-sm text-muted whitespace-pre-wrap leading-6">
            {job.description}
          </p>
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold">Requirements</h3>
              <button
                onClick={() => {
                  if (!requirementsOpen)
                    requirementsBaseline.current =
                      JSON.stringify(requirementForm);
                  setRequirementsOpen((open) => !open);
                }}
                className="text-xs text-accent"
              >
                {requirementsOpen ? "Close editor" : "Edit requirements"}
              </button>
            </div>
            {job.requirements?.requiredSkills?.length ? (
              <div className="flex flex-wrap gap-2">
                {job.requirements.requiredSkills.map((skill) => (
                  <span
                    key={skill}
                    className="bg-tint px-2 py-1 text-xs rounded"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">
                Required skills have not been added.
              </p>
            )}
            {job.requirements?.preferredSkills?.length ? (
              <p className="text-xs text-muted mt-2">
                Preferred: {job.requirements.preferredSkills.join(", ")}
              </p>
            ) : null}
          </div>
          {requirementsOpen && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                requirementsMutation.mutate();
              }}
              className="mt-4 border-t border-hairline pt-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs text-muted">
                  Required skills, one per line
                  <textarea
                    rows={4}
                    className="input-base mt-1"
                    value={requirementForm.requiredSkills}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        requiredSkills: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Preferred skills, one per line
                  <textarea
                    rows={4}
                    className="input-base mt-1"
                    value={requirementForm.preferredSkills}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        preferredSkills: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Responsibilities, one per line
                  <textarea
                    rows={4}
                    className="input-base mt-1"
                    value={requirementForm.responsibilities}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        responsibilities: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Certifications, one per line
                  <textarea
                    rows={4}
                    className="input-base mt-1"
                    value={requirementForm.certifications}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        certifications: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="text-xs text-muted">
                  Minimum experience
                  <input
                    type="number"
                    min="0"
                    max="60"
                    className="input-base mt-1"
                    value={requirementForm.minExperience}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        minExperience: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Maximum experience
                  <input
                    type="number"
                    min="0"
                    max="60"
                    className="input-base mt-1"
                    value={requirementForm.maxExperience}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        maxExperience: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Education
                  <input
                    className="input-base mt-1"
                    value={requirementForm.education}
                    onChange={(event) =>
                      setRequirementForm((old) => ({
                        ...old,
                        education: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              {requirementsMutation.isError && (
                <p className="text-xs text-red-600">
                  {requirementsMutation.error instanceof Error
                    ? requirementsMutation.error.message
                    : "Could not save requirements."}
                </p>
              )}
              <button
                disabled={requirementsMutation.isPending}
                className="btn-primary"
              >
                {requirementsMutation.isPending
                  ? "Saving…"
                  : "Save requirements"}
              </button>
            </form>
          )}
        </section>
        <section className="card">
          <h2 className="font-semibold mb-3">Role details</h2>
          <dl className="space-y-3 text-sm">
            {[
              ["Employment type", job.employmentType?.replace("_", " ")],
              ["Location", job.location],
              ["Department", job.department],
              [
                "Experience range",
                job.experienceMin == null && job.experienceMax == null
                  ? null
                  : `${job.experienceMin ?? 0}–${job.experienceMax ?? "Any"} years`,
              ],
              ["Education", job.requirements?.education],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-ink mt-0.5">{value || "Not specified"}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">Job-specific scoring weights</h2>
            <p className="text-xs text-muted mt-1">
              These weights override your workspace defaults for future
              evaluations of this role.
            </p>
          </div>
          <span
            className={`text-sm font-semibold num ${weightTotal === 100 ? "text-ink" : "text-red-600"}`}
          >
            {weightTotal}% / 100%
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(
            [
              ["requiredSkillsWeight", "Required skills"],
              ["experienceWeight", "Experience"],
              ["projectWeight", "Projects"],
              ["preferredSkillsWeight", "Preferred skills"],
              ["educationWeight", "Education"],
            ] as Array<[keyof typeof weights, string]>
          ).map(([key, label]) => (
            <label key={key} className="text-xs text-muted">
              {label}
              <input
                type="number"
                min="0"
                max="100"
                value={weights[key]}
                onChange={(event) =>
                  setWeights((current) => ({
                    ...current,
                    [key]: Math.max(
                      0,
                      Math.min(100, Number(event.target.value) || 0),
                    ),
                  }))
                }
                className="input-base mt-1"
              />
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          Scores support human review. They do not decide outcomes.
        </p>
        <div className="flex items-center gap-3 mt-3">
          <button
            onClick={() => weightsMutation.mutate()}
            disabled={weightsMutation.isPending || weightTotal !== 100}
            className="btn-secondary"
          >
            {weightsMutation.isPending ? "Saving…" : "Save job weights"}
          </button>
          {weightsMutation.isError && (
            <span className="text-xs text-red-600">
              {weightsMutation.error instanceof Error
                ? weightsMutation.error.message
                : "Could not save weights."}
            </span>
          )}
        </div>
      </section>
      <section className="card">
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold">Candidates</h2>
          <Link
            to={`/candidates?jobId=${job.id}`}
            className="text-xs text-accent"
          >
            View all candidates
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base mobile-stack min-w-[600px]">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Stage</th>
                <th>Match score</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {job.candidates.length ? (
                job.candidates.slice(0, 20).map((candidate) => (
                  <tr key={candidate.id}>
                    <td data-label="Candidate" data-mobile-full="true">
                      <Link
                        to={`/candidates/${candidate.id}`}
                        className="font-medium hover:text-accent"
                      >
                        {candidate.fullName || "Name not found"}
                      </Link>
                      <p className="text-xs text-muted">
                        {candidate.email || "Email not found"}
                      </p>
                    </td>
                    <td data-label="Stage">
                      {candidate.stage.replace(/_/g, " ")}
                    </td>
                    <td data-label="Match score" className="num">
                      {candidate.score == null ? "—" : `${candidate.score}%`}
                    </td>
                    <td data-label="Added" className="text-muted">
                      {new Date(candidate.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={4}
                    className="text-center py-8 text-sm text-muted"
                  >
                    No candidates for this job yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {editOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 p-3 grid place-items-center overflow-y-auto"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditOpen(false);
          }}
        >
          <section
            className="w-full max-w-xl bg-white rounded-lg border border-hairline p-5 my-6"
            ref={editDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-job-title"
          >
            <h2 id="edit-job-title" className="font-semibold text-lg mb-4">
              Edit job details
            </h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                updateMutation.mutate();
              }}
              className="space-y-3"
            >
              <label className="block text-xs text-muted">
                Title
                <input
                  required
                  minLength={2}
                  maxLength={200}
                  className="input-base mt-1"
                  value={editForm.title}
                  onChange={(event) =>
                    setEditForm((old) => ({
                      ...old,
                      title: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="block text-xs text-muted">
                Description
                <textarea
                  required
                  minLength={10}
                  rows={6}
                  maxLength={10000}
                  className="input-base mt-1"
                  value={editForm.description}
                  onChange={(event) =>
                    setEditForm((old) => ({
                      ...old,
                      description: event.target.value,
                    }))
                  }
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs text-muted">
                  Department
                  <input
                    className="input-base mt-1"
                    value={editForm.department}
                    onChange={(event) =>
                      setEditForm((old) => ({
                        ...old,
                        department: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Location
                  <input
                    className="input-base mt-1"
                    value={editForm.location}
                    onChange={(event) =>
                      setEditForm((old) => ({
                        ...old,
                        location: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Employment type
                  <select
                    className="input-base mt-1"
                    value={editForm.employmentType}
                    onChange={(event) =>
                      setEditForm((old) => ({
                        ...old,
                        employmentType: event.target.value,
                      }))
                    }
                  >
                    <option value="">Not set</option>
                    <option value="FULL_TIME">Full time</option>
                    <option value="PART_TIME">Part time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="REMOTE">Remote</option>
                    <option value="INTERNSHIP">Internship</option>
                  </select>
                </label>
                <label className="text-xs text-muted">
                  Minimum experience
                  <input
                    type="number"
                    min="0"
                    max="60"
                    className="input-base mt-1"
                    value={editForm.experienceMin}
                    onChange={(event) =>
                      setEditForm((old) => ({
                        ...old,
                        experienceMin: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs text-muted">
                  Maximum experience
                  <input
                    type="number"
                    min="0"
                    max="60"
                    className="input-base mt-1"
                    value={editForm.experienceMax}
                    onChange={(event) =>
                      setEditForm((old) => ({
                        ...old,
                        experienceMax: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              {updateMutation.isError && (
                <p className="text-xs text-red-600" role="alert">
                  {updateMutation.error instanceof Error
                    ? updateMutation.error.message
                    : "Could not update job."}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    updateMutation.isPending ||
                    editForm.title.trim().length < 2 ||
                    editForm.description.trim().length < 10 ||
                    (editForm.experienceMin !== "" &&
                      editForm.experienceMax !== "" &&
                      Number(editForm.experienceMax) <
                        Number(editForm.experienceMin))
                  }
                  className="btn-primary"
                >
                  {updateMutation.isPending ? "Saving…" : "Save job"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
