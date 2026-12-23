import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Plus,
  Bot,
  Upload,
  FileText,
  Users,
  Briefcase,
  Clock,
  CheckCircle,
  Calendar,
  ArrowRight,
} from "lucide-react";
import { api } from "@/lib/api";

type Stats = {
  activeJobs: number;
  totalJobs: number;
  totalCandidates: number;
  resumesProcessed: number;
  shortlisted: number;
  pendingReviews: number;
  scheduledInterviews: number;
};
type Analytics = {
  applicationsByMonth: Array<{ month: string; count: number }>;
  candidatesByStage: Array<{ stage: string; count: number }>;
  recentActivity: Array<{
    id: string;
    action: string;
    target: string;
    createdAt: string;
  }>;
  selected: number;
  candidatesPerJob: Array<{ jobId: string; title: string; count: number }>;
  matchScoreDistribution: Array<{ range: string; count: number }>;
  shortlistedVsRejected: Array<{ stage: string; count: number }>;
};
type Job = {
  id: string;
  title: string;
  status: string;
  location?: string | null;
  candidates: Array<{ id: string }>;
};
type ResumeBatchPreview = {
  id: string;
  jobId: string | null;
  status: string;
  totalFiles: number;
  processedFiles: number;
  failedFiles: number;
  createdAt: string;
};

function Skeleton() {
  return (
    <div className="space-y-5" aria-label="Loading dashboard">
      {" "}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="card animate-pulse h-24">
            <div className="h-3 w-24 bg-tint rounded mb-4" />
            <div className="h-7 w-16 bg-tint rounded" />
          </div>
        ))}
      </div>
      <div className="card h-72 animate-pulse" />
      <div className="card h-56 animate-pulse" />
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
    refetch,
  } = useQuery<Stats>({
    queryKey: ["dashboard-stats"],
    queryFn: () => api.get<Stats>("/jobs/stats").then((r) => r.data),
  });
  const { data: analytics } = useQuery<Analytics>({
    queryKey: ["analytics"],
    queryFn: () => api.get<Analytics>("/analytics").then((r) => r.data),
  });
  const { data: jobsData } = useQuery<{ jobs: Job[] }>({
    queryKey: ["active-jobs-preview"],
    queryFn: () =>
      api
        .get<{ jobs: Job[] }>("/jobs?status=ACTIVE&page=1&pageSize=4")
        .then((r) => r.data),
  });
  const resumeBatchesQuery = useQuery<{ batches: ResumeBatchPreview[] }>({
    queryKey: ["dashboard-resume-batches"],
    queryFn: () =>
      api
        .get<{ batches: ResumeBatchPreview[] }>("/resumes/batches")
        .then((r) => r.data),
    refetchInterval: (query) => {
      const batches =
        (query.state.data as { batches: ResumeBatchPreview[] } | undefined)
          ?.batches ?? [];
      return batches.some((batch) =>
        ["QUEUED", "PROCESSING"].includes(batch.status),
      )
        ? 3000
        : false;
    },
  });

  const cards = [
    { label: "Active Jobs", value: stats?.activeJobs, icon: Briefcase },
    { label: "Total Jobs", value: stats?.totalJobs, icon: FileText },
    { label: "Total Candidates", value: stats?.totalCandidates, icon: Users },
    {
      label: "Resumes Processed",
      value: stats?.resumesProcessed,
      icon: FileText,
    },
    { label: "Shortlisted", value: stats?.shortlisted, icon: CheckCircle },
    { label: "Pending Reviews", value: stats?.pendingReviews, icon: Clock },
    {
      label: "Scheduled Interviews",
      value: stats?.scheduledInterviews,
      icon: Calendar,
    },
  ];
  const funnel = useMemo(() => {
    const counts = new Map(
      (analytics?.candidatesByStage ?? []).map((row) => [row.stage, row.count]),
    );
    return [
      ["Applied", counts.get("Applied") ?? 0],
      ["Under Review", counts.get("Under Review") ?? 0],
      ["Shortlisted", counts.get("Shortlisted") ?? 0],
      ["Interview Scheduled", counts.get("Interview Scheduled") ?? 0],
      ["Selected", counts.get("Selected") ?? 0],
    ] as Array<[string, number]>;
  }, [analytics?.candidatesByStage]);

  if (statsLoading) return <Skeleton />;
  if (statsError || !stats)
    return (
      <section className="card">
        <h1 className="text-xl font-semibold">Dashboard unavailable</h1>
        <p className="text-sm text-muted mt-2">
          The workspace metrics could not be loaded.
        </p>
        <button className="btn-primary mt-4" onClick={() => void refetch()}>
          Retry
        </button>
      </section>
    );

  const quickActions = [
    { label: "Create Job", icon: Plus, path: "/jobs?create=1", primary: true },
    { label: "Upload Resumes", icon: Upload, path: "/resume-intelligence" },
    { label: "Ask AI Recruiter", icon: Bot, path: "/ai-recruiter" },
    { label: "View Candidates", icon: Users, path: "/candidates" },
    {
      label: "Generate Job Description",
      icon: FileText,
      path: "/job-publishing",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Dashboard</h1>
          <p className="text-sm text-muted mt-1">
            Recruitment activity at a glance.
          </p>
        </div>
        <button
          onClick={() => navigate("/jobs?create=1")}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" />
          Create Job
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="card min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted leading-4">{card.label}</p>
              <card.icon
                className="w-4 h-4 text-muted shrink-0"
                strokeWidth={1.7}
              />
            </div>
            <p className="text-2xl font-semibold num mt-2">
              {(card.value ?? 0).toLocaleString()}
            </p>
          </div>
        ))}
      </div>
      {(stats.totalJobs === 0 ||
        stats.resumesProcessed === 0 ||
        stats.totalCandidates === 0) && (
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="font-semibold">First-run checklist</h2>
              <p className="text-xs text-muted mt-1">
                Set up your workspace with a few real records.
              </p>
            </div>
            <span className="text-xs text-muted num">
              {
                [
                  stats.totalJobs > 0,
                  stats.resumesProcessed > 0,
                  stats.totalCandidates > 0,
                ].filter(Boolean).length
              }
              /3 completed
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {[
              {
                done: stats.totalJobs > 0,
                title: "Create a job",
                detail: "Define the role and required skills.",
                path: "/jobs?create=1",
              },
              {
                done: stats.resumesProcessed > 0,
                title: "Upload resumes",
                detail: "Process PDF, DOCX or ZIP files.",
                path: "/resume-intelligence",
              },
              {
                done: stats.totalCandidates > 0,
                title: "Review candidates",
                detail: "Inspect evidence and confirm next steps.",
                path: "/candidates",
              },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.path}
                className="border border-hairline rounded-md p-3 hover:bg-tint"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">{item.title}</p>
                  <span
                    className={`text-xs ${item.done ? "text-accent" : "text-muted"}`}
                  >
                    {item.done ? "Complete" : "Next step"}
                  </span>
                </div>
                <p className="text-xs text-muted mt-1">{item.detail}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-semibold">Resume Intelligence</h2>
            <p className="text-xs text-muted mt-1">
              Recent upload batches and processing results.
            </p>
          </div>
          <Link to="/resume-intelligence" className="text-xs text-accent">
            Open Resume Intelligence <ArrowRight className="w-3 h-3 inline" />
          </Link>
        </div>
        {resumeBatchesQuery.isLoading ? (
          <p className="py-4 text-sm text-muted">Loading resume batches…</p>
        ) : resumeBatchesQuery.isError ? (
          <div className="py-3 text-sm" role="alert">
            <p className="text-muted">Resume batch data could not be loaded.</p>
            <button
              className="text-xs text-accent underline mt-2"
              onClick={() => void resumeBatchesQuery.refetch()}
            >
              Retry
            </button>
          </div>
        ) : resumeBatchesQuery.data?.batches.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {resumeBatchesQuery.data.batches.slice(0, 6).map((batch) => {
              const percent = batch.totalFiles
                ? Math.min(
                    100,
                    Math.round((batch.processedFiles / batch.totalFiles) * 100),
                  )
                : 0;
              return (
                <Link
                  key={batch.id}
                  to={`/resume-intelligence?${batch.jobId ? `jobId=${encodeURIComponent(batch.jobId)}&` : ""}batchId=${encodeURIComponent(batch.id)}`}
                  className="border border-hairline rounded-md p-3 hover:bg-tint"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-sm font-medium">
                      {batch.status.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-muted">
                      {new Date(batch.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1">
                    {batch.processedFiles} / {batch.totalFiles} processed ·{" "}
                    {batch.failedFiles} failed
                  </p>
                  <div className="h-1.5 bg-tint rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-accent"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted mt-1">
                    {percent}% complete
                  </p>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="py-4 text-sm text-muted">
            No resume batches yet. Upload resumes to see candidate extraction
            and scoring progress here.
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="card xl:col-span-2 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold">Applications over time</h2>
              <p className="text-xs text-muted mt-1">
                New candidate records in the last six months
              </p>
            </div>
            <Link to="/analytics" className="text-xs text-accent">
              Full analytics <ArrowRight className="w-3 h-3 inline" />
            </Link>
          </div>
          <div className="h-64">
            {analytics?.applicationsByMonth?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.applicationsByMonth}
                  margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="applications-fill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#1f3bff"
                        stopOpacity={0.16}
                      />
                      <stop offset="100%" stopColor="#1f3bff" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e7e7ea" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "#5f6368" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "#5f6368" }}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#1f3bff"
                    strokeWidth={2}
                    fill="url(#applications-fill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-sm text-muted">
                No application activity yet. Upload resumes to start building
                your pipeline.
              </div>
            )}
          </div>
        </section>
        <section className="card">
          <h2 className="font-semibold">Pipeline funnel</h2>
          <p className="text-xs text-muted mt-1 mb-5">
            Candidates by current stage
          </p>
          <div className="space-y-4">
            {funnel.map(([label, count]) => (
              <div key={label}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-muted">{label}</span>
                  <span className="num font-medium">{count}</span>
                </div>
                <div className="h-1.5 bg-tint rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full"
                    style={{
                      width: `${stats.totalCandidates ? Math.min(100, (count / stats.totalCandidates) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="card min-w-0">
          <h2 className="font-semibold">Candidates per job</h2>
          <p className="text-xs text-muted mt-1 mb-3">
            Most recently created roles
          </p>
          <div className="h-52">
            {analytics?.candidatesPerJob?.some((item) => item.count > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.candidatesPerJob}
                  margin={{ left: -12, right: 8, top: 4, bottom: 18 }}
                >
                  <CartesianGrid stroke="#e7e7ea" vertical={false} />
                  <XAxis
                    dataKey="title"
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={52}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: "#5f6368" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip />
                  <Bar dataKey="count" fill="#aeb2bd" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-xs text-muted">
                No job records yet.
              </div>
            )}
          </div>
        </section>
        <section className="card min-w-0">
          <h2 className="font-semibold">Match score distribution</h2>
          <p className="text-xs text-muted mt-1 mb-3">
            Scores recorded for completed evaluations
          </p>
          <div className="h-52">
            {analytics?.matchScoreDistribution?.some(
              (item) => item.count > 0,
            ) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.matchScoreDistribution}>
                  <CartesianGrid stroke="#e7e7ea" vertical={false} />
                  <XAxis
                    dataKey="range"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#5f6368" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1f3bff" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-xs text-muted">
                No evaluations yet.
              </div>
            )}
          </div>
        </section>
        <section className="card min-w-0">
          <h2 className="font-semibold">Shortlisted vs rejected</h2>
          <p className="text-xs text-muted mt-1 mb-3">
            Current human-controlled outcomes
          </p>
          <div className="h-52">
            {analytics?.shortlistedVsRejected?.some(
              (item) => item.count > 0,
            ) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.shortlistedVsRejected}>
                  <CartesianGrid stroke="#e7e7ea" vertical={false} />
                  <XAxis
                    dataKey="stage"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#5f6368" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip />
                  <Bar dataKey="count" fill="#aeb2bd" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-xs text-muted">
                No outcome records yet.
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="card xl:col-span-2">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-semibold">Recent activity</h2>
            <Link to="/notifications" className="text-xs text-accent">
              Notifications
            </Link>
          </div>
          {analytics?.recentActivity?.length ? (
            <div className="divide-y divide-hairline">
              {analytics.recentActivity.map((activity) => (
                <div key={activity.id} className="py-3 flex items-center gap-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm capitalize text-ink">
                      {activity.action}
                    </p>
                    <p className="text-xs text-muted truncate">
                      {activity.target}
                    </p>
                  </div>
                  <time
                    className="text-xs text-muted whitespace-nowrap"
                    title={new Date(activity.createdAt).toLocaleString()}
                  >
                    {new Date(activity.createdAt).toLocaleDateString()}
                  </time>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-sm text-muted">
              Activity will appear here as jobs, resumes and candidates are
              processed.
            </div>
          )}
        </section>
        <section className="card">
          <h2 className="font-semibold mb-3">Quick actions</h2>
          <div className="space-y-1">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => navigate(action.path)}
                className={`w-full flex items-center gap-3 px-3 py-3 text-sm rounded-md text-left ${action.primary ? "bg-accent text-white hover:bg-accent/90" : "text-muted hover:bg-tint hover:text-ink"}`}
              >
                <action.icon className="w-4 h-4" />
                {action.label}
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold">Active jobs</h2>
          <Link to="/jobs" className="text-xs text-accent">
            All jobs
          </Link>
        </div>
        {jobsData?.jobs?.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {jobsData.jobs.map((job) => (
              <Link
                key={job.id}
                to={`/jobs/${job.id}`}
                className="border border-hairline rounded-md p-3 hover:bg-tint"
              >
                <p className="text-sm font-medium">{job.title}</p>
                <p className="text-xs text-muted mt-1">
                  {job.location || "Location not set"} · {job.candidates.length}{" "}
                  candidates
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted py-4">
            No active roles yet. Create a job to start hiring.
          </p>
        )}
      </section>
    </div>
  );
}
