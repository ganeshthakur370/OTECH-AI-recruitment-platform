import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { Link, useSearchParams } from "react-router-dom";
import {
  Upload,
  FileText,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Clock,
  Trash2,
} from "lucide-react";
import { api, getApiOrigin } from "@/lib/api";
import { useAuthStore } from "@/lib/authStore";
import { VirtualizedList } from "@/components/VirtualizedList";
import { useUnsavedChanges } from "@/hooks/unsavedChanges";
import { Button } from "@/components/ui";

type Job = { id: string; title: string; status: string };
type BatchFile = {
  id: string;
  originalName: string;
  status: string;
  error?: string | null;
  resume?: {
    id: string;
    status: string;
    score: number | null;
    error?: string | null;
    candidate?: { id: string; fullName: string | null } | null;
  } | null;
};
type Batch = {
  id: string;
  jobId: string | null;
  status: string;
  totalFiles: number;
  processedFiles: number;
  failedFiles: number;
  createdAt: string;
  files?: BatchFile[];
};
type ResumeRecord = {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  status: string;
  score: number | null;
  createdAt: string;
  candidate: { id: string; fullName: string | null } | null;
  batch: { id: string; status: string } | null;
};

const statusIcon = (status: string) =>
  status === "SCORED" ? CheckCircle : status === "FAILED" ? AlertCircle : Clock;

export default function ResumeIntelligencePage() {
  const [searchParams] = useSearchParams();
  const [jobId, setJobId] = useState(searchParams.get("jobId") ?? "");
  const [files, setFiles] = useState<FileList | null>(null);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(
    searchParams.get("batchId"),
  );
  useEffect(() => {
    const requestedJobId = searchParams.get("jobId");
    const requestedBatchId = searchParams.get("batchId");
    if (requestedJobId) setJobId(requestedJobId);
    if (requestedBatchId) setActiveBatchId(requestedBatchId);
  }, [searchParams]);
  const [notice, setNotice] = useState("");
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  useUnsavedChanges("resume-upload-form", Boolean(files?.length && jobId));

  const jobsQuery = useQuery<{ jobs: Job[] }>({
    queryKey: ["jobs-for-resume"],
    queryFn: () =>
      api.get<{ jobs: Job[] }>("/jobs?page=1&pageSize=100").then((r) => r.data),
  });
  const batchesQuery = useQuery<{ batches: Batch[] }>({
    queryKey: ["resume-batches"],
    queryFn: () =>
      api.get<{ batches: Batch[] }>("/resumes/batches").then((r) => r.data),
    refetchInterval: (query) => {
      const batches =
        (query.state.data as { batches: Batch[] } | undefined)?.batches ?? [];
      return batches.some((batch) =>
        ["QUEUED", "PROCESSING"].includes(batch.status),
      )
        ? 2500
        : false;
    },
  });
  const resumesQuery = useQuery<{ resumes: ResumeRecord[]; total: number }>({
    queryKey: ["resumes-library"],
    queryFn: () =>
      api
        .get<{ resumes: ResumeRecord[]; total: number }>(
          "/resumes?page=1&pageSize=100",
        )
        .then((response) => response.data),
  });
  const resumeRecords = resumesQuery.data?.resumes ?? [];
  const deleteResumeMutation = useMutation({
    mutationFn: (resumeId: string) => api.delete(`/resumes/${resumeId}`),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["resumes-library"] }),
        queryClient.invalidateQueries({ queryKey: ["resume-batches"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]);
      setNotice("Resume permanently deleted.");
    },
  });
  const batches = useMemo(
    () => batchesQuery.data?.batches ?? [],
    [batchesQuery.data?.batches],
  );
  const activeBatch = useMemo(
    () =>
      batches.find((batch) => batch.id === activeBatchId) ?? batches[0] ?? null,
    [batches, activeBatchId],
  );
  const batchDetail = useQuery<Batch>({
    queryKey: ["resume-batch", activeBatch?.id],
    queryFn: () =>
      api.get<Batch>(`/resumes/batches/${activeBatch?.id}`).then((r) => r.data),
    enabled: Boolean(activeBatch?.id),
    refetchInterval:
      activeBatch && ["QUEUED", "PROCESSING"].includes(activeBatch.status)
        ? 2000
        : false,
  });
  const displayedBatch =
    batchDetail.data?.id === activeBatch?.id ? batchDetail.data : activeBatch;

  useEffect(() => {
    if (!accessToken) return;
    const socket = io(getApiOrigin(), {
      path: "/socket.io",
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });
    const refresh = (payload: { batchId?: string }) => {
      void queryClient.invalidateQueries({ queryKey: ["resume-batches"] });
      if (payload.batchId)
        void queryClient.invalidateQueries({
          queryKey: ["resume-batch", payload.batchId],
        });
    };
    socket.on("resume:batch-progress", refresh);
    socket.on("resume:file-progress", refresh);
    return () => {
      socket.off("resume:batch-progress", refresh);
      socket.off("resume:file-progress", refresh);
      socket.disconnect();
    };
  }, [accessToken, queryClient]);

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!jobId) throw new Error("Choose a job before uploading resumes.");
      if (!files?.length)
        throw new Error("Choose at least one PDF, DOCX or ZIP file.");
      if (files.length > 500)
        throw new Error("A batch can contain at most 500 uploaded files.");
      const form = new FormData();
      form.append("jobId", jobId);
      for (let index = 0; index < files.length; index += 1) {
        const file = files.item(index);
        if (file) form.append("files", file);
      }
      return api
        .upload<Batch>("/resumes/upload-batch", form)
        .then((r) => r.data);
    },
    onSuccess: async (batch) => {
      setActiveBatchId(batch.id);
      setNotice(
        "Batch accepted. Resume extraction and scoring will continue in the background.",
      );
      setFiles(null);
      const input = document.getElementById(
        "resume-files",
      ) as HTMLInputElement | null;
      if (input) input.value = "";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["resume-batches"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] }),
      ]);
    },
  });
  const retryMutation = useMutation({
    mutationFn: (batchId: string) =>
      api.post(`/resumes/batches/${batchId}/retry`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["resume-batches"] });
      if (activeBatch?.id)
        await queryClient.invalidateQueries({
          queryKey: ["resume-batch", activeBatch.id],
        });
    },
  });

  const total = displayedBatch?.totalFiles ?? 0;
  const processed = displayedBatch?.processedFiles ?? 0;
  const progress = total
    ? Math.min(100, Math.round((processed / total) * 100))
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Resume Intelligence</h1>
        <p className="text-sm text-muted mt-1">
          Upload a batch against a role. OTech extracts evidence, computes a
          transparent score and ranks candidates.
        </p>
      </div>
      <p className="text-xs text-muted border-l-2 border-accent pl-3">
        Scores support human review. They do not decide outcomes. Protected
        characteristics are excluded from scoring.
      </p>

      {jobsQuery.isError && (
        <div className="card border border-red-200 text-sm" role="alert">
          <p className="font-medium">
            Could not load jobs for resume evaluation.
          </p>
          <p className="text-xs text-muted mt-1">
            {jobsQuery.error instanceof Error
              ? jobsQuery.error.message
              : "The job list request failed."}
          </p>
          <Button
            className="mt-3"
            variant="secondary"
            onClick={() => void jobsQuery.refetch()}
          >
            Retry jobs
          </Button>
        </div>
      )}
      {!jobsQuery.isLoading &&
        jobsQuery.isSuccess &&
        jobsQuery.data.jobs.length === 0 && (
          <div className="card text-sm">
            <p className="font-medium">
              Create a job before uploading resumes.
            </p>
            <p className="text-xs text-muted mt-1">
              Resume evaluation needs a role description and its requirements.
            </p>
            <Link
              className="text-accent text-xs underline inline-block mt-2"
              to="/jobs?create=1"
            >
              Create your first job
            </Link>
          </div>
        )}

      <section className="card">
        <h2 className="font-semibold mb-4">Upload resumes</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setNotice("");
            uploadMutation.mutate();
          }}
          className="space-y-3"
        >
          <label className="block text-sm text-muted">
            Choose job
            <select
              required
              value={jobId}
              onChange={(event) => setJobId(event.target.value)}
              className="input-base mt-1"
            >
              <option value="">Select a job</option>
              {(jobsQuery.data?.jobs ?? []).map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} ({job.status})
                </option>
              ))}
            </select>
          </label>
          <label className="block border border-dashed border-hairline rounded-md p-5 text-center cursor-pointer hover:bg-tint">
            <Upload className="w-6 h-6 mx-auto text-muted mb-2" />
            <span className="block text-sm font-medium">
              Choose PDF, DOCX or ZIP files
            </span>
            <span className="block text-xs text-muted mt-1">
              Up to 500 resumes per batch. Each file must be within the
              configured upload limit.
            </span>
            <input
              id="resume-files"
              type="file"
              accept=".pdf,.docx,.zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip"
              multiple
              className="sr-only"
              onChange={(event) => setFiles(event.target.files)}
            />
          </label>
          {files?.length ? (
            <p className="text-sm text-muted">
              {files.length} file(s) selected ·{" "}
              {(
                Array.from(files).reduce((sum, file) => sum + file.size, 0) /
                (1024 * 1024)
              ).toFixed(1)}{" "}
              MB total
            </p>
          ) : null}
          {uploadMutation.isError && (
            <p className="text-sm text-red-600" role="alert">
              {uploadMutation.error instanceof Error
                ? uploadMutation.error.message
                : "Upload failed."}
            </p>
          )}
          {notice && (
            <p className="text-sm text-green-700" role="status">
              {notice}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            disabled={uploadMutation.isPending || !jobId || !files?.length}
          >
            <Upload className="w-4 h-4" />
            {uploadMutation.isPending ? "Uploading…" : "Upload and analyze"}
          </Button>
        </form>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            <h2 className="font-semibold">Resume library</h2>
            <p className="text-xs text-muted mt-1">
              Manage individual resume files. Deleting a resume removes its
              stored document and detaches it from the candidate profile.
            </p>
          </div>
          <span className="text-xs text-muted">
            {resumesQuery.data?.total ?? 0} total
          </span>
        </div>
        {deleteResumeMutation.isError && (
          <p className="text-xs text-red-600 mb-3" role="alert">
            {deleteResumeMutation.error instanceof Error
              ? deleteResumeMutation.error.message
              : "Could not delete resume."}
          </p>
        )}
        {resumesQuery.status === "pending" ? (
          <div className="h-24 animate-pulse bg-tint rounded" />
        ) : resumesQuery.status === "error" ? (
          <div className="text-sm text-muted">
            Resume library could not be loaded.{" "}
            <button
              type="button"
              className="text-accent underline"
              onClick={() => void resumesQuery.refetch()}
            >
              Retry
            </button>
          </div>
        ) : resumeRecords.length ? (
          <div className="overflow-x-auto">
            <table className="table-base mobile-stack">
              <thead>
                <tr>
                  <th>Resume</th>
                  <th>Candidate</th>
                  <th>Status</th>
                  <th>Added</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {resumeRecords.map((resume) => (
                  <tr key={resume.id}>
                    <td data-label="Resume">
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-4 h-4 text-muted" />
                        <span className="text-sm font-medium">
                          {resume.fileName}
                        </span>
                      </span>
                      <span className="block text-xs text-muted">
                        {(resume.fileSize / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </td>
                    <td data-label="Candidate">
                      {resume.candidate ? (
                        <Link
                          className="text-accent hover:underline"
                          to={`/candidates/${resume.candidate.id}`}
                        >
                          {resume.candidate.fullName || "Candidate profile"}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted">
                          No linked profile
                        </span>
                      )}
                    </td>
                    <td data-label="Status">
                      <span className="text-xs">
                        {resume.status}
                        {resume.score == null ? "" : ` · ${resume.score}%`}
                      </span>
                    </td>
                    <td data-label="Added" className="text-xs text-muted">
                      {new Date(resume.createdAt).toLocaleDateString()}
                    </td>
                    <td data-label="Actions">
                      <button
                        type="button"
                        className="text-xs text-red-600 inline-flex items-center gap-1 disabled:opacity-40"
                        disabled={deleteResumeMutation.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Permanently delete ${resume.fileName}?`,
                            )
                          )
                            deleteResumeMutation.mutate(resume.id);
                        }}
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted">
            No resumes are stored yet.
          </p>
        )}
      </section>

      <section className="card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="font-semibold">Batch progress</h2>
            <p className="text-xs text-muted mt-1">
              Progress is persisted and resumes after an API restart.
            </p>
          </div>
          <select
            value={displayedBatch?.id ?? ""}
            onChange={(event) => setActiveBatchId(event.target.value || null)}
            className="input-base sm:w-64"
          >
            <option value="">Latest batch</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {new Date(batch.createdAt).toLocaleString()} · {batch.status}
              </option>
            ))}
          </select>
        </div>
        {batchesQuery.isLoading ? (
          <div className="py-10 text-center text-sm text-muted">
            Loading resume batches…
          </div>
        ) : batchesQuery.isError ? (
          <div className="py-8 text-center" role="alert">
            <p className="text-sm font-medium">
              Resume batches could not be loaded.
            </p>
            <p className="text-xs text-muted mt-1">
              {batchesQuery.error instanceof Error
                ? batchesQuery.error.message
                : "The batch list request failed."}
            </p>
            <Button
              className="mt-3"
              variant="secondary"
              onClick={() => void batchesQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : displayedBatch ? (
          <>
            <div className="flex justify-between text-sm mb-2">
              <span className="font-medium">{displayedBatch.status}</span>
              <span className="num text-muted">
                {processed} / {total} processed · {displayedBatch.failedFiles}{" "}
                failed
              </span>
            </div>
            <div className="h-2 bg-tint rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs text-muted">
              <span>{progress}% complete</span>
              <span>{displayedBatch.id}</span>
            </div>
            {batchDetail.isError && (
              <div
                className="mt-3 rounded border border-red-200 p-3 text-xs"
                role="alert"
              >
                <p className="font-medium">
                  Detailed batch files could not be loaded.
                </p>
                <p className="mt-1">
                  {batchDetail.error instanceof Error
                    ? batchDetail.error.message
                    : "Request failed."}
                </p>
                <Button
                  className="mt-2"
                  variant="secondary"
                  onClick={() => void batchDetail.refetch()}
                >
                  Retry batch details
                </Button>
              </div>
            )}
            {batchDetail.isLoading && (
              <p className="mt-3 text-xs text-muted">
                Loading detailed resume results…
              </p>
            )}
            {batchDetail.isSuccess &&
              batchDetail.data?.id === activeBatch?.id &&
              (() => {
                const batchFiles = batchDetail.data.files ?? [];
                const renderFile = (file: BatchFile, compact = false) => {
                  const Icon = statusIcon(file.status);
                  return (
                    <div
                      className={`flex h-full items-center gap-3 px-3 ${compact ? "border-b border-hairline" : "border-b border-hairline"}`}
                    >
                      <FileText className="w-4 h-4 shrink-0 text-muted" />
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-medium"
                          title={file.originalName}
                        >
                          {file.originalName}
                        </p>
                        <p className="mt-1 truncate text-xs text-muted">
                          {file.resume?.candidate?.id ? (
                            <a
                              className="text-accent hover:underline"
                              href={`/candidates/${file.resume.candidate.id}`}
                            >
                              {file.resume.candidate.fullName ||
                                "Name not found"}
                            </a>
                          ) : (
                            "No candidate linked"
                          )}{" "}
                          ·{" "}
                          {file.error ||
                            file.resume?.error ||
                            "No additional details"}
                        </p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs">
                        <Icon className="h-3.5 w-3.5" />
                        {file.status}
                      </span>
                      <span className="num w-12 shrink-0 text-right text-sm">
                        {file.resume?.score == null
                          ? "—"
                          : `${file.resume.score}%`}
                      </span>
                    </div>
                  );
                };
                return batchFiles.length === 0 ? (
                  <p className="mt-4 py-6 text-center text-sm text-muted">
                    No files are recorded in this batch yet.
                  </p>
                ) : batchFiles.length > 100 ? (
                  <div className="mt-4">
                    <VirtualizedList
                      items={batchFiles}
                      itemHeight={68}
                      height={560}
                      label="Resume files in batch"
                      getKey={(file) => file.id}
                      renderItem={(file) => renderFile(file, true)}
                    />
                    <p className="mt-2 text-[11px] text-muted">
                      Showing a virtualized window of {batchFiles.length} files
                      to keep large batches responsive.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto mt-4">
                    <table className="table-base mobile-stack min-w-[620px]">
                      <thead>
                        <tr>
                          <th>File</th>
                          <th>Status</th>
                          <th>Candidate</th>
                          <th>Score</th>
                          <th>Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchFiles.map((file) => {
                          const Icon = statusIcon(file.status);
                          return (
                            <tr key={file.id}>
                              <td data-label="File" data-mobile-full="true">
                                <span className="flex items-center gap-2">
                                  <FileText className="w-4 h-4 text-muted" />
                                  {file.originalName}
                                </span>
                              </td>
                              <td data-label="Status">
                                <span className="flex items-center gap-1.5 text-xs">
                                  <Icon className="w-3.5 h-3.5" />
                                  {file.status}
                                </span>
                              </td>
                              <td data-label="Candidate">
                                {file.resume?.candidate?.id ? (
                                  <a
                                    className="text-accent hover:underline"
                                    href={`/candidates/${file.resume.candidate.id}`}
                                  >
                                    {file.resume.candidate.fullName ||
                                      "Name not found"}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td data-label="Score" className="num">
                                {file.resume?.score == null
                                  ? "—"
                                  : `${file.resume.score}%`}
                              </td>
                              <td
                                data-label="Details"
                                className="text-xs text-muted"
                              >
                                {file.error || file.resume?.error || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            {displayedBatch.failedFiles > 0 && (
              <div className="flex justify-end mt-3">
                <Button
                  variant="secondary"
                  onClick={() => retryMutation.mutate(displayedBatch.id)}
                  disabled={retryMutation.isPending}
                >
                  <RefreshCw className="w-4 h-4" />
                  {retryMutation.isPending ? "Retrying…" : "Retry failed files"}
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="py-10 text-center">
            <FileText className="w-8 h-8 mx-auto text-muted mb-2" />
            <p className="text-sm text-muted">
              No resume batches yet. Upload resumes to create your first batch.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
