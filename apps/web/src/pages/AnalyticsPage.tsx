import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Line,
  LineChart,
} from "recharts";
import {
  Activity,
  BarChart3,
  CalendarDays,
  Download,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";

type AIAnalytics = {
  totalCalls: number;
  toolCallCount: number;
  completionRate: number;
  averageProcessingTimeMs: number | null;
  toolUsage: Record<string, number>;
};

type Analytics = {
  totalApplications: number;
  totalJobs: number;
  totalCandidates: number;
  totalResumes: number;
  activeJobs: number;
  shortlisted: number;
  interviews: number;
  selected: number;
  applicationsByMonth: Array<{ month: string; count: number }>;
  candidatesByStage: Array<{ stage: string; count: number }>;
  averageScore: number;
  timeToHire: number | null;
  aiUsage: Array<{ date: string; count: number }>;
  rejected: number;
  frequentMatchedSkills: Array<{ label: string; count: number }>;
  undocumentedRequirements: Array<{ label: string; count: number }>;
};

function downloadCsv(name: string, rows: string[][]) {
  const csv = rows
    .map((row) =>
      row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","),
    )
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AnalyticsPage() {
  const [range, setRange] = useState("6");
  const { data, isLoading, isError, refetch } = useQuery<Analytics>({
    queryKey: ["analytics"],
    queryFn: () => api.get<Analytics>("/analytics").then((r) => r.data),
  });
  const { data: aiMetrics } = useQuery<AIAnalytics>({
    queryKey: ["ai-analytics"],
    queryFn: () => api.get<AIAnalytics>("/analytics/ai").then((r) => r.data),
    staleTime: 60_000,
  });
  const applications = useMemo(
    () => (data?.applicationsByMonth ?? []).slice(-Number(range)),
    [data?.applicationsByMonth, range],
  );
  const stages = data?.candidatesByStage ?? [];
  const totalAi = data?.aiUsage.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const exportReport = () => {
    if (!data) return;
    downloadCsv("otech-recruitment-analytics.csv", [
      ["Metric", "Value"],
      ["Total jobs", String(data.totalJobs)],
      ["Active jobs", String(data.activeJobs)],
      ["Total candidates", String(data.totalCandidates)],
      ["Resumes processed", String(data.totalResumes)],
      ["Shortlisted", String(data.shortlisted)],
      ["Interviews", String(data.interviews)],
      ["Selected", String(data.selected)],
      ["Average match score", String(data.averageScore)],
      ["Rejected", String(data.rejected ?? 0)],
      [
        "Average time to hire (days)",
        data.timeToHire == null ? "Not available" : String(data.timeToHire),
      ],
      [],
      ["Month", "New candidates"],
      ...data.applicationsByMonth.map((item) => [
        item.month,
        String(item.count),
      ]),
      [],
      ["Candidate stage", "Count"],
      ...stages.map((item) => [item.stage, String(item.count)]),
      [],
      ["Date", "AI operations"],
      ...(data.aiUsage ?? []).map((item) => [item.date, String(item.count)]),
    ]);
  };

  if (isLoading)
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-tint rounded animate-pulse" />
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-24 animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="card h-72 animate-pulse" />
          <div className="card h-72 animate-pulse" />
        </div>
      </div>
    );
  if (isError || !data)
    return (
      <section className="card">
        <h1 className="text-xl font-semibold">Analytics unavailable</h1>
        <p className="text-sm text-muted mt-2">
          Metrics could not be loaded from the workspace database.
        </p>
        <button onClick={() => void refetch()} className="btn-primary mt-4">
          Retry
        </button>
      </section>
    );

  const stats = [
    { label: "Total candidates", value: data.totalCandidates, icon: Users },
    { label: "Active jobs", value: data.activeJobs, icon: CalendarDays },
    {
      label: "Average match score",
      value: `${data.averageScore}%`,
      icon: BarChart3,
    },
    { label: "AI operations · 7 days", value: totalAi, icon: Activity },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Analytics</h1>
          <p className="text-sm text-muted mt-1">
            Recruitment performance from the records in your workspace.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Application chart range"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="input-base w-auto"
          >
            <option value="3">Last 3 months</option>
            <option value="6">Last 6 months</option>
          </select>
          <button onClick={exportReport} className="btn-secondary">
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="card">
            <div className="flex justify-between items-center">
              <p className="text-xs text-muted">{stat.label}</p>
              <stat.icon className="w-4 h-4 text-muted" />
            </div>
            <p className="text-2xl font-semibold num mt-3">{stat.value}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="card min-w-0">
          <h2 className="font-semibold">New candidates over time</h2>
          <p className="text-xs text-muted mt-1 mb-4">
            Monthly candidate creation
          </p>
          <div className="h-72">
            {applications.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={applications}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid stroke="#e7e7ea" vertical={false} />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "#5f6368" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "#5f6368" }}
                  />
                  <Tooltip />
                  <Line
                    dataKey="count"
                    type="monotone"
                    stroke="#1f3bff"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-sm text-muted">
                No candidate records in this period.
              </div>
            )}
          </div>
        </section>
        <section className="card min-w-0">
          <h2 className="font-semibold">Candidate pipeline</h2>
          <p className="text-xs text-muted mt-1 mb-4">
            Current stage distribution
          </p>
          <div className="h-72">
            {stages.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stages}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                >
                  <CartesianGrid stroke="#e7e7ea" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="stage"
                    width={128}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#5f6368" }}
                  />
                  <Tooltip />
                  <Bar dataKey="count" radius={[0, 3, 3, 0]}>
                    {stages.map((item) => (
                      <Cell
                        key={item.stage}
                        fill={
                          item.stage === "Shortlisted" ||
                          item.stage === "Selected"
                            ? "#1f3bff"
                            : "#aeb2bd"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-sm text-muted">
                No candidates in the pipeline.
              </div>
            )}
          </div>
        </section>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="card">
          <h2 className="font-semibold">Frequently matched requirements</h2>
          <p className="text-xs text-muted mt-1 mb-3">
            Requirements evidenced across recent evaluations
          </p>
          {data.frequentMatchedSkills.length ? (
            <div className="space-y-3">
              {data.frequentMatchedSkills.map((item) => (
                <div key={item.label}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{item.label}</span>
                    <span className="num text-muted">{item.count}</span>
                  </div>
                  <div className="h-1.5 bg-tint rounded-full mt-1 overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full"
                      style={{
                        width: `${Math.max(4, (item.count / data.frequentMatchedSkills[0].count) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted py-6">
              Matched requirements appear after resume evaluations.
            </p>
          )}
        </section>
        <section className="card">
          <h2 className="font-semibold">Requirements needing documentation</h2>
          <p className="text-xs text-muted mt-1 mb-3">
            Frequently missing evidence in recent evaluations
          </p>
          {data.undocumentedRequirements.length ? (
            <div className="space-y-3">
              {data.undocumentedRequirements.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 border-b border-hairline pb-2 text-sm"
                >
                  <span>{item.label}</span>
                  <span className="num text-muted">{item.count}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted py-6">
              No recurring evidence gaps have been recorded.
            </p>
          )}
        </section>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="card">
          <h2 className="font-semibold">Pipeline totals</h2>
          <dl className="mt-3 space-y-3 text-sm">
            {[
              ["Total jobs", data.totalJobs],
              ["Total resumes", data.totalResumes],
              ["Shortlisted", data.shortlisted],
              ["Interviews", data.interviews],
              ["Selected", data.selected],
            ].map(([label, value]) => (
              <div key={label as string} className="flex justify-between">
                <dt className="text-muted">{label as string}</dt>
                <dd className="font-medium num">{value as number}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card xl:col-span-2">
          <h2 className="font-semibold">AI operations</h2>
          <p className="text-xs text-muted mt-1 mb-3">
            Recorded AI and manual-fallback requests from the last seven days.
          </p>
          <div className="h-44">
            {data.aiUsage?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.aiUsage}>
                  <CartesianGrid stroke="#e7e7ea" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value: string) =>
                      new Date(value).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                      })
                    }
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
              <div className="h-full grid place-items-center text-sm text-muted">
                No AI operations recorded.
              </div>
            )}
          </div>
          <p className="text-xs text-muted mt-2">
            Average time to hire:{" "}
            {data.timeToHire == null
              ? "Not available yet"
              : `${data.timeToHire} days (based on selected candidate stage history)`}
            .
          </p>
          <div className="grid grid-cols-3 gap-3 border-t border-hairline mt-3 pt-3">
            <div>
              <p className="text-xs text-muted">Tool calls · 30 days</p>
              <p className="text-lg font-semibold num mt-1">
                {aiMetrics?.toolCallCount ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Completion rate</p>
              <p className="text-lg font-semibold num mt-1">
                {aiMetrics ? `${aiMetrics.completionRate}%` : "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Avg. tool time</p>
              <p className="text-lg font-semibold num mt-1">
                {aiMetrics?.averageProcessingTimeMs == null
                  ? "—"
                  : `${(aiMetrics.averageProcessingTimeMs / 1000).toFixed(1)}s`}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
