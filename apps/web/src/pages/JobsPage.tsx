import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  Plus,
  Search,
  Users,
  ExternalLink,
  X,
  LayoutGrid,
  List,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { Button, Input } from "@/components/ui";

type Job = {
  id: string;
  title: string;
  status: "ACTIVE" | "DRAFT" | "PAUSED" | "CLOSED";
  department?: string | null;
  location?: string | null;
  createdAt: string;
  candidates: Array<{ id: string; fullName: string | null; stage: string }>;
};
const tabs = ["All", "Active", "Draft", "Paused", "Closed"] as const;
const statusForTab: Record<(typeof tabs)[number], string | undefined> = {
  All: undefined,
  Active: "ACTIVE",
  Draft: "DRAFT",
  Paused: "PAUSED",
  Closed: "CLOSED",
};

export default function JobsPage() {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]>("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"table" | "cards">("table");
  const [createOpen, setCreateOpen] = useState(false);
  const createDialogRef = useRef<HTMLElement>(null);
  useFocusTrap(createDialogRef, createOpen);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("otech_job_create_draft");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          const draft = parsed as Record<string, unknown>;
          if (typeof draft.title === "string") setTitle(draft.title);
          if (typeof draft.description === "string")
            setDescription(draft.description);
          if (typeof draft.department === "string")
            setDepartment(draft.department);
          if (typeof draft.location === "string") setLocation(draft.location);
          if (typeof draft.employmentType === "string")
            setEmploymentType(draft.employmentType);
        }
      }
    } catch {
      localStorage.removeItem("otech_job_create_draft");
    } finally {
      setDraftLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    const draft = { title, description, department, location, employmentType };
    if (Object.values(draft).some((value) => value.trim()))
      localStorage.setItem("otech_job_create_draft", JSON.stringify(draft));
    else localStorage.removeItem("otech_job_create_draft");
  }, [draftLoaded, title, description, department, location, employmentType]);

  useEffect(() => {
    if (searchParams.get("create") === "1") {
      setCreateOpen(true);
      setSearchParams(
        (current) => {
          current.delete("create");
          return current;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const { data, isLoading, isError, refetch } = useQuery<{
    jobs: Job[];
    total: number;
  }>({
    queryKey: ["jobs", activeTab, search, page],
    queryFn: () =>
      api
        .get<{ jobs: Job[]; total: number }>(
          `/jobs?page=${page}&pageSize=20${statusForTab[activeTab] ? `&status=${statusForTab[activeTab]}` : ""}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
        )
        .then((r) => r.data),
  });
  const createMutation = useMutation({
    mutationFn: () =>
      api.post<Job>("/jobs", {
        title,
        description,
        department: department || null,
        location: location || null,
        ...(employmentType ? { employmentType } : {}),
        status: "DRAFT",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["jobs"] });
      localStorage.removeItem("otech_job_create_draft");
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setDepartment("");
      setLocation("");
      setEmploymentType("");
    },
  });
  const jobs = data?.jobs ?? [];
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / 20));
  const deleteMutation = useMutation({
    mutationFn: (job: Job) => api.delete(`/jobs/${job.id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["jobs"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      await queryClient.invalidateQueries({
        queryKey: ["active-jobs-preview"],
      });
    },
  });
  const deleteJob = (job: Job) => {
    if (
      window.confirm(
        `Delete “${job.title}”? This permanently removes the job and related records. This action cannot be undone.`,
      )
    )
      deleteMutation.mutate(job);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Jobs</h1>
          <p className="text-sm text-muted mt-1">
            Create and manage roles in your hiring pipeline.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4" />
          Create job
        </Button>
      </div>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto border border-hairline rounded-md p-1">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setActiveTab(tab);
                setPage(1);
              }}
              className={`px-3 py-2 text-xs sm:text-sm rounded whitespace-nowrap ${activeTab === tab ? "bg-ink text-white" : "text-muted hover:bg-tint"}`}
            >
              {tab}
            </button>
          ))}
        </div>
        <label className="relative sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search jobs"
            className="pl-9"
          />
        </label>
      </div>
      {isLoading ? (
        <div className="card animate-pulse h-64" />
      ) : isError ? (
        <div className="card">
          <p className="text-sm text-muted">Could not load jobs.</p>
          <button
            onClick={() => void refetch()}
            className="text-sm text-accent mt-2"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {data?.total ?? 0} roles · page {page} of {pageCount}
            </p>
            <div className="flex border border-hairline rounded-md p-1">
              <button
                aria-label="Table view"
                aria-pressed={view === "table"}
                onClick={() => setView("table")}
                className={`p-2 rounded ${view === "table" ? "bg-tint text-ink" : "text-muted"}`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                aria-label="Card view"
                aria-pressed={view === "cards"}
                onClick={() => setView("cards")}
                className={`p-2 rounded ${view === "cards" ? "bg-tint text-ink" : "text-muted"}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
          {view === "table" ? (
            <div className="card">
              <div className="overflow-x-auto">
                <table className="table-base mobile-stack min-w-[680px]">
                  <thead>
                    <tr>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Department</th>
                      <th>Candidates</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.length ? (
                      jobs.map((job) => (
                        <tr key={job.id}>
                          <td data-label="Role" data-mobile-full="true">
                            <Link
                              to={`/jobs/${job.id}`}
                              className="font-medium text-ink hover:text-accent"
                            >
                              {job.title}
                            </Link>
                            <p className="text-xs text-muted mt-1">
                              {job.location || "Location not set"}
                            </p>
                          </td>
                          <td data-label="Status">
                            <span className="text-xs px-2 py-1 rounded bg-tint">
                              {job.status.replace("_", " ")}
                            </span>
                          </td>
                          <td data-label="Department" className="text-muted">
                            {job.department || "—"}
                          </td>
                          <td data-label="Candidates">
                            <Users className="w-4 h-4 inline mr-1 text-muted" />
                            {job.candidates.length}
                          </td>
                          <td data-label="Created" className="text-muted">
                            {new Date(job.createdAt).toLocaleDateString()}
                          </td>
                          <td data-label="Actions">
                            <div className="flex items-center gap-3">
                              <Link
                                to={`/jobs/${job.id}`}
                                aria-label={`Open ${job.title}`}
                                className="text-muted hover:text-accent"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => deleteJob(job)}
                                disabled={deleteMutation.isPending}
                                aria-label={`Delete ${job.title}`}
                                title="Delete job"
                                className="text-muted hover:text-red-600 disabled:opacity-40"
                              >
                                <Trash2 className="w-4 h-4" />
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
                          No jobs in this view. Create a job to get started.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : jobs.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {jobs.map((job) => (
                <article
                  key={job.id}
                  className="card hover:border-ink/30 transition-colors"
                >
                  <Link to={`/jobs/${job.id}`} className="block">
                    <div className="flex justify-between gap-2">
                      <span className="text-xs px-2 py-1 rounded bg-tint">
                        {job.status.replace("_", " ")}
                      </span>
                      <ExternalLink className="w-4 h-4 text-muted" />
                    </div>
                    <h2 className="font-semibold mt-3">{job.title}</h2>
                    <p className="text-xs text-muted mt-1">
                      {[job.department, job.location]
                        .filter(Boolean)
                        .join(" · ") || "Role details not set"}
                    </p>
                    <div className="mt-4 pt-3 border-t border-hairline flex justify-between text-xs text-muted">
                      <span>
                        <Users className="w-3.5 h-3.5 inline mr-1" />
                        {job.candidates.length} candidates
                      </span>
                      <span>
                        {new Date(job.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </Link>
                  <div className="flex justify-end mt-2">
                    <button
                      type="button"
                      onClick={() => deleteJob(job)}
                      disabled={deleteMutation.isPending}
                      className="text-xs text-red-600 inline-flex items-center gap-1 disabled:opacity-40"
                      aria-label={`Delete ${job.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete job
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="card text-center py-10 text-sm text-muted">
              No jobs in this view. Create a job to get started.
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              className="btn-secondary"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
            >
              Previous
            </button>
            <button
              className="btn-secondary"
              onClick={() =>
                setPage((current) => Math.min(pageCount, current + 1))
              }
              disabled={page >= pageCount}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {deleteMutation.isError && (
        <p role="alert" className="text-xs text-red-600">
          {deleteMutation.error instanceof Error
            ? deleteMutation.error.message
            : "Could not delete job."}
        </p>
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
            className="w-full max-w-lg bg-white rounded-lg border border-hairline p-5"
            ref={createDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-job-title"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 id="create-job-title" className="text-lg font-semibold">
                  Create a job
                </h2>
                <p className="text-xs text-muted mt-1">
                  Save as a draft, then complete the role requirements. Your
                  unsaved form is saved in this browser.
                </p>
              </div>
              <button onClick={() => setCreateOpen(false)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                createMutation.mutate();
              }}
              className="space-y-3"
            >
              <label className="block text-xs text-muted">
                Job title
                <input
                  required
                  minLength={2}
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input-base mt-1"
                  placeholder="Senior Backend Engineer"
                />
              </label>
              <label className="block text-xs text-muted">
                Description
                <textarea
                  required
                  minLength={10}
                  maxLength={10000}
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input-base mt-1"
                  placeholder="Describe the role, responsibilities and skills..."
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs text-muted">
                  Department
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="input-base mt-1"
                  />
                </label>
                <label className="block text-xs text-muted">
                  Location
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="input-base mt-1"
                    placeholder="Remote / Kolkata"
                  />
                </label>
                <label className="block text-xs text-muted">
                  Employment type
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="input-base mt-1"
                  >
                    <option value="">Not set</option>
                    <option value="FULL_TIME">Full time</option>
                    <option value="PART_TIME">Part time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="REMOTE">Remote</option>
                    <option value="INTERNSHIP">Internship</option>
                  </select>
                </label>
              </div>
              {createMutation.isError && (
                <p className="text-sm text-red-600" role="alert">
                  {createMutation.error instanceof Error
                    ? createMutation.error.message
                    : "Could not create the job."}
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
                    title.trim().length < 2 ||
                    description.trim().length < 10
                  }
                  className="btn-primary"
                >
                  {createMutation.isPending ? "Saving…" : "Save draft"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
