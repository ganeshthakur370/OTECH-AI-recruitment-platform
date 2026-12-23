import { useEffect, useMemo, useState, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  Search,
  Users,
  X,
  ArrowRight,
  LayoutGrid,
  List,
  BookmarkPlus,
  BookmarkCheck,
  Trash2,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ArrowUpDown,
} from "lucide-react";
import { api } from "@/lib/api";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { Button, Checkbox, Input, Select } from "@/components/ui";

type Candidate = {
  id: string;
  fullName: string | null;
  isSaved?: boolean;
  email?: string | null;
  stage: string;
  score?: number | null;
  createdAt: string;
  currentTitle?: string | null;
  currentCompany?: string | null;
  skills?: Array<{ id?: string; name: string }>;
  evaluations?: Array<{
    score: number;
    jobId: string;
    job: { id: string; title: string };
    matchedRequirements: string[];
    undocumentedRequirements: string[];
    verifyInInterview: string[];
    evidence: Array<{ claim: string; excerpt: string | null }>;
  }>;
};
type Comparison = {
  candidates: Candidate[];
  narrative: {
    summary: string;
    differences: string[];
    verifyInInterview: string[];
    mode: "ai" | "manual";
  };
};
type SavedFilter = { name: string; search: string; stage: string };
type ColumnKey = "stage" | "score" | "createdAt";
type SortKey = "name" | ColumnKey;
type BulkUndo = {
  updates: Array<{ candidateId: string; stage: string; expectedStage: string }>;
  count: number;
};

const stageOptions = [
  "APPLIED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
  "FINAL_REVIEW",
  "SELECTED",
  "REJECTED",
];
const stageLabel = (stage: string) =>
  stage
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (part) => part.toUpperCase());
const readSavedFilters = (): SavedFilter[] => {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem("otech_candidate_filters") ?? "[]",
    );
    return Array.isArray(value)
      ? value.filter((item): item is SavedFilter =>
          Boolean(
            item &&
            typeof item.name === "string" &&
            typeof item.search === "string" &&
            typeof item.stage === "string",
          ),
        )
      : [];
  } catch {
    return [];
  }
};
const readColumns = (): Record<ColumnKey, boolean> => {
  try {
    const saved = JSON.parse(
      localStorage.getItem("otech_candidate_columns") ?? "{}",
    ) as Partial<Record<ColumnKey, unknown>>;
    return {
      stage: saved.stage !== false,
      score: saved.score !== false,
      createdAt: saved.createdAt !== false,
    };
  } catch {
    return { stage: true, score: true, createdAt: true };
  }
};
const readWidths = (): Record<"name" | ColumnKey, number> => {
  try {
    const saved = JSON.parse(
      localStorage.getItem("otech_candidate_column_widths") ?? "{}",
    ) as Record<string, unknown>;
    const width = (key: string, fallback: number) =>
      typeof saved[key] === "number" && Number.isFinite(saved[key])
        ? Math.min(520, Math.max(100, saved[key] as number))
        : fallback;
    return {
      name: width("name", 280),
      stage: width("stage", 170),
      score: width("score", 150),
      createdAt: width("createdAt", 150),
    };
  } catch {
    return { name: 280, stage: 170, score: 150, createdAt: 150 };
  }
};

function ColumnResizeHandle({
  label,
  width,
  onResize,
}: {
  label: string;
  width: number;
  onResize: (width: number) => void;
}) {
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column`}
      aria-valuemin={100}
      aria-valuemax={520}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      className="absolute right-0 top-2 bottom-2 w-2 cursor-col-resize touch-none select-none hover:bg-accent/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      onPointerDown={(event) => {
        event.preventDefault();
        drag.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: width,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (state && state.pointerId === event.pointerId)
          onResize(
            Math.min(
              520,
              Math.max(100, state.startWidth + event.clientX - state.startX),
            ),
          );
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          onResize(
            Math.min(
              520,
              Math.max(100, width + (event.key === "ArrowRight" ? 16 : -16)),
            ),
          );
        }
      }}
    />
  );
}

export default function CandidatesPage() {
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const comparisonDialogRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<"table" | "board">("table");
  const [bulkStage, setBulkStage] = useState("");
  const [savedFilters, setSavedFilters] =
    useState<SavedFilter[]>(readSavedFilters);
  const [undo, setUndo] = useState<{
    id: string;
    previous: string;
    current: string;
    name: string;
  } | null>(null);
  const [bulkUndo, setBulkUndo] = useState<BulkUndo | null>(null);
  const [page, setPage] = useState(1);
  const [visibleColumns, setVisibleColumns] =
    useState<Record<ColumnKey, boolean>>(readColumns);
  const [columnWidths, setColumnWidths] = useState(readWidths);
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>(
    { key: "createdAt", direction: "desc" },
  );
  const [stageAnnouncement, setStageAnnouncement] = useState("");
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get("jobId");
  const queryClient = useQueryClient();
  useFocusTrap(comparisonDialogRef, comparisonOpen);

  const { data, isLoading, isError, refetch } = useQuery<{
    candidates: Candidate[];
    total: number;
  }>({
    queryKey: ["candidates", search, stage, jobId, page],
    queryFn: () =>
      api
        .get<{ candidates: Candidate[]; total: number }>(
          `/candidates?page=${page}&pageSize=100${search ? `&search=${encodeURIComponent(search)}` : ""}${stage ? `&stage=${stage}` : ""}${jobId ? `&jobId=${jobId}` : ""}`,
        )
        .then((r) => r.data),
  });

  const stageMutation = useMutation({
    mutationFn: ({
      id,
      next,
      expected,
    }: {
      id: string;
      next: string;
      expected?: string;
      undoing?: boolean;
    }) =>
      api.patch(`/candidates/${id}/stage`, {
        stage: next,
        ...(expected ? { expectedStage: expected } : {}),
      }),
    onMutate: async ({ id, next }) => {
      await queryClient.cancelQueries({ queryKey: ["candidates"] });
      const previous = queryClient.getQueryData<{
        candidates: Candidate[];
        total: number;
      }>(["candidates", search, stage, jobId, page]);
      const candidate = previous?.candidates.find((item) => item.id === id);
      if (previous && candidate) {
        setBulkUndo(null);
        queryClient.setQueryData(["candidates", search, stage, jobId, page], {
          ...previous,
          candidates: previous.candidates.map((item) =>
            item.id === id ? { ...item, stage: next } : item,
          ),
        });
      }
      return {
        previous,
        previousStage: candidate?.stage,
        candidateName: candidate?.fullName || "Candidate",
      };
    },
    onSuccess: (_result, variables, context) => {
      setStageAnnouncement(`Candidate moved to ${stageLabel(variables.next)}.`);
      if (
        !variables.undoing &&
        context?.previousStage &&
        context.previousStage !== variables.next
      ) {
        setUndo({
          id: variables.id,
          previous: context.previousStage,
          current: variables.next,
          name: context.candidateName,
        });
      }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous)
        queryClient.setQueryData(
          ["candidates", search, stage, jobId, page],
          context.previous,
        );
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["candidates"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });

  const savedMutation = useMutation({
    mutationFn: ({ id, isSaved }: { id: string; isSaved: boolean }) =>
      api.patch(`/candidates/${id}/saved`, { isSaved }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["candidates"] });
    },
  });
  const deleteCandidateMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/candidates/${id}`),
    onSuccess: async (_result, id) => {
      setSelected((current) =>
        current.filter((candidateId) => candidateId !== id),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });

  const compareQuery = useQuery<Comparison>({
    queryKey: ["candidate-compare", selected],
    queryFn: () =>
      api
        .post<Comparison>("/ai/tool-call", {
          tool: "compare_candidates",
          args: { candidateIds: selected },
        })
        .then((r) => r.data),
    enabled: comparisonOpen && selected.length >= 2,
  });

  const bulkMutation = useMutation({
    mutationFn: async () => {
      if (!bulkStage || !selected.length)
        throw new Error("Select candidates and a target stage first.");

      const updates = selected.map((candidateId) => ({
        candidateId,
        stage: bulkStage,
      }));
      return api
        .post<{
          updated: Array<{ id: string; previousStage: string; stage: string }>;
          count: number;
        }>("/candidates/bulk-stage", { updates })
        .then((response) => response.data);
    },
    onSuccess: async (result) => {
      setSelected([]);
      setBulkStage("");
      setUndo(null);
      setBulkUndo(
        result.count
          ? {
              count: result.count,
              updates: result.updated.map((item) => ({
                candidateId: item.id,
                stage: item.previousStage,
                expectedStage: item.stage,
              })),
            }
          : null,
      );
      setStageAnnouncement(
        `${result.count} candidate${result.count === 1 ? "" : "s"} updated.`,
      );
      await queryClient.invalidateQueries({ queryKey: ["candidates"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics"] });
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const bulkUndoMutation = useMutation({
    mutationFn: () => {
      if (!bulkUndo) throw new Error("There is no bulk update to undo.");
      return api.post("/candidates/bulk-stage", { updates: bulkUndo.updates });
    },
    onSuccess: async () => {
      setStageAnnouncement("Bulk stage update undone.");
      setBulkUndo(null);
      await queryClient.invalidateQueries({ queryKey: ["candidates"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics"] });
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const candidates = useMemo(() => data?.candidates ?? [], [data?.candidates]);
  const comparedCandidates = useMemo(
    () => compareQuery.data?.candidates ?? [],
    [compareQuery.data?.candidates],
  );
  const sharedEvaluationJobId = comparedCandidates[0]?.evaluations?.[0]?.jobId;
  const comparableScores =
    Boolean(sharedEvaluationJobId) &&
    comparedCandidates.every(
      (candidate) =>
        candidate.evaluations?.[0]?.jobId === sharedEvaluationJobId,
    );
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 100));
  const columns = useMemo(
    () =>
      stageOptions.map((item) => ({
        stage: item,
        candidates: candidates.filter((candidate) => candidate.stage === item),
      })),
    [candidates],
  );
  const sortedCandidates = useMemo(
    () =>
      [...candidates].sort((left, right) => {
        let result = 0;
        if (sort.key === "name")
          result = (left.fullName ?? "").localeCompare(
            right.fullName ?? "",
            undefined,
            { sensitivity: "base" },
          );
        else if (sort.key === "stage")
          result = stageLabel(left.stage).localeCompare(
            stageLabel(right.stage),
          );
        else if (sort.key === "score")
          result = (left.score ?? -1) - (right.score ?? -1);
        else result = Date.parse(left.createdAt) - Date.parse(right.createdAt);
        return sort.direction === "asc" ? result : -result;
      }),
    [candidates, sort],
  );
  const comparisonRows = useMemo(() => {
    const rows: Array<{ label: string; values: string[] }> = [
      {
        label: "Stage",
        values: comparedCandidates.map((candidate) =>
          stageLabel(candidate.stage),
        ),
      },
      {
        label: "Match score",
        values: comparedCandidates.map((candidate) =>
          !comparableScores
            ? "Not comparable across roles"
            : candidate.evaluations?.[0]?.score == null
              ? "Not found"
              : `${candidate.evaluations[0].score}%`,
        ),
      },
      {
        label: "Current role",
        values: comparedCandidates.map(
          (candidate) => candidate.currentTitle || "Not found",
        ),
      },
      {
        label: "Company",
        values: comparedCandidates.map(
          (candidate) => candidate.currentCompany || "Not found",
        ),
      },
      {
        label: "Skills",
        values: comparedCandidates.map(
          (candidate) =>
            (candidate.skills ?? [])
              .map((skill) => skill.name)
              .sort((a, b) => a.localeCompare(b))
              .join(", ") || "Not documented",
        ),
      },
      {
        label: "Evaluated role",
        values: comparedCandidates.map(
          (candidate) =>
            candidate.evaluations?.[0]?.job.title || "Not evaluated",
        ),
      },
    ];
    return rows.filter(
      (row) =>
        new Set(row.values.map((value) => value.trim().toLocaleLowerCase()))
          .size > 1,
    );
  }, [comparedCandidates, comparableScores]);

  useEffect(() => {
    localStorage.setItem(
      "otech_candidate_columns",
      JSON.stringify(visibleColumns),
    );
  }, [visibleColumns]);
  useEffect(() => {
    localStorage.setItem(
      "otech_candidate_column_widths",
      JSON.stringify(columnWidths),
    );
  }, [columnWidths]);

  const toggleSelected = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < 100
          ? [...current, id]
          : current,
    );
  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : {
            key,
            direction: key === "createdAt" || key === "score" ? "desc" : "asc",
          },
    );
  const resizeColumn = (key: keyof typeof columnWidths, width: number) =>
    setColumnWidths((current) => ({ ...current, [key]: width }));
  const saveFilter = () => {
    const name = window.prompt("Name this candidate filter");
    if (!name?.trim()) return;
    const next = [
      ...savedFilters.filter((item) => item.name !== name.trim()),
      { name: name.trim().slice(0, 50), search, stage },
    ].slice(-10);
    setSavedFilters(next);
    localStorage.setItem("otech_candidate_filters", JSON.stringify(next));
  };
  const moveByKeyboard = (candidate: Candidate, direction: -1 | 1) => {
    const currentIndex = stageOptions.indexOf(candidate.stage);
    const next = stageOptions[currentIndex + direction];
    if (next)
      stageMutation.mutate({
        id: candidate.id,
        next,
        expected: candidate.stage,
      });
  };
  const sortableHeader = (
    label: string,
    key: SortKey,
    width: number,
    widthKey: keyof typeof columnWidths,
  ) => (
    <th className="relative" style={{ width }} key={key}>
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className="inline-flex items-center gap-1 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent rounded"
        aria-label={`Sort by ${label}, currently ${sort.key === key ? sort.direction : "not sorted"}`}
      >
        {label}
        <ArrowUpDown
          className={`w-3 h-3 ${sort.key === key ? "text-accent" : "opacity-40"}`}
        />
        {sort.key === key && <span className="sr-only">{sort.direction}</span>}
      </button>
      <ColumnResizeHandle
        label={label}
        width={width}
        onResize={(next) => resizeColumn(widthKey, next)}
      />
    </th>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Candidates</h1>
          <p className="text-sm text-muted mt-1">
            Review evidence and track stages.{" "}
            {jobId
              ? "Scores are scoped to this job."
              : "Scores show each candidate’s latest evaluated role; filter by job before comparing."}
          </p>
        </div>
        <span className="text-sm text-muted">
          {data?.total ?? 0} candidates
        </span>
      </div>
      <div className="flex flex-col lg:flex-row gap-2">
        <label className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
              setSelected([]);
            }}
            className="pl-9"
            placeholder="Search name, email or company"
          />
        </label>
        <Select
          value={stage}
          onChange={(event) => {
            setStage(event.target.value);
            setPage(1);
            setSelected([]);
          }}
          className="lg:w-56"
          aria-label="Filter by stage"
        >
          <option value="">All stages</option>
          {stageOptions.map((option) => (
            <option key={option} value={option}>
              {stageLabel(option)}
            </option>
          ))}
        </Select>
        <Button variant="secondary" onClick={saveFilter}>
          <BookmarkPlus className="w-4 h-4" />
          Save filter
        </Button>
        {view === "table" && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setColumnsOpen((open) => !open)}
              aria-expanded={columnsOpen}
              aria-controls="candidate-column-menu"
              className="btn-secondary"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Columns
            </button>
            {columnsOpen && (
              <div
                id="candidate-column-menu"
                className="absolute right-0 top-full mt-2 z-20 w-52 rounded-md border border-hairline bg-white p-3 shadow-popover"
              >
                <p className="text-xs font-semibold mb-2">Visible columns</p>
                {(["stage", "score", "createdAt"] as ColumnKey[]).map((key) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 py-1.5 text-sm"
                  >
                    <Checkbox
                      checked={visibleColumns[key]}
                      onChange={(event) =>
                        setVisibleColumns((current) => ({
                          ...current,
                          [key]: event.target.checked,
                        }))
                      }
                    />
                    {key === "createdAt"
                      ? "Added"
                      : key === "score"
                        ? "Role match"
                        : "Stage"}
                  </label>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setVisibleColumns({
                      stage: true,
                      score: true,
                      createdAt: true,
                    });
                    setColumnWidths({
                      name: 280,
                      stage: 170,
                      score: 150,
                      createdAt: 150,
                    });
                  }}
                  className="text-xs text-accent mt-2"
                >
                  Reset columns
                </button>
              </div>
            )}
          </div>
        )}
        <div className="flex border border-hairline rounded-md p-1">
          <button
            onClick={() => setView("table")}
            aria-pressed={view === "table"}
            className={`p-2 rounded ${view === "table" ? "bg-tint text-ink" : "text-muted"}`}
            aria-label="Table view"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            onClick={() => setView("board")}
            aria-pressed={view === "board"}
            className={`p-2 rounded ${view === "board" ? "bg-tint text-ink" : "text-muted"}`}
            aria-label="Kanban board"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        </div>
      </div>
      {savedFilters.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {savedFilters.map((filter) => (
            <button
              key={filter.name}
              onClick={() => {
                setSearch(filter.search);
                setStage(filter.stage);
                setPage(1);
                setSelected([]);
              }}
              className="text-xs border border-hairline rounded-full px-3 py-1.5 hover:bg-tint"
            >
              {filter.name}
              {filter.stage ? ` · ${stageLabel(filter.stage)}` : ""}
            </button>
          ))}
        </div>
      )}

      {selected.length > 0 && (
        <div className="sticky top-[64px] z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-tint border border-hairline rounded-md p-3">
          <p className="text-sm">
            {selected.length} selected{" "}
            <span className="text-xs text-muted">
              (select 2–3 to compare, or bulk update)
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={bulkStage}
              onChange={(event) => setBulkStage(event.target.value)}
              className="input-base sm:w-48"
              aria-label="Move selected candidates to stage"
            >
              <option value="">Bulk move to…</option>
              {stageOptions.map((option) => (
                <option key={option} value={option}>
                  {stageLabel(option)}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                setBulkUndo(null);
                bulkMutation.mutate();
              }}
              disabled={!bulkStage || bulkMutation.isPending}
              className="btn-secondary"
            >
              {bulkMutation.isPending ? "Updating…" : "Apply"}
            </button>
            <button
              disabled={selected.length < 2 || selected.length > 3}
              onClick={() => setComparisonOpen(true)}
              className="btn-primary"
            >
              Compare
            </button>
            <button onClick={() => setSelected([])} className="btn-secondary">
              Clear
            </button>
          </div>
        </div>
      )}
      {bulkMutation.isError && (
        <p className="text-sm text-red-600" role="alert">
          {bulkMutation.error instanceof Error
            ? bulkMutation.error.message
            : "Bulk update failed."}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {stageAnnouncement}
      </p>

      {isLoading ? (
        <div className="card h-64 animate-pulse" />
      ) : isError ? (
        <div className="card">
          <p className="text-sm text-muted">
            Candidate records could not be loaded.
          </p>
          <button
            onClick={() => void refetch()}
            className="text-sm text-accent mt-2"
          >
            Retry
          </button>
        </div>
      ) : view === "table" ? (
        <section className="card">
          <div className="overflow-x-auto">
            <table
              className="table-base mobile-stack min-w-[760px]"
              style={{ tableLayout: "fixed" }}
            >
              <thead>
                <tr>
                  <th className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all visible candidates"
                      checked={
                        candidates.length > 0 &&
                        candidates.every((candidate) =>
                          selected.includes(candidate.id),
                        )
                      }
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? Array.from(
                                new Set([
                                  ...selected,
                                  ...candidates.map(
                                    (candidate) => candidate.id,
                                  ),
                                ]),
                              ).slice(0, 100)
                            : selected.filter(
                                (id) =>
                                  !candidates.some(
                                    (candidate) => candidate.id === id,
                                  ),
                              ),
                        )
                      }
                    />
                  </th>
                  {sortableHeader(
                    "Candidate",
                    "name",
                    columnWidths.name,
                    "name",
                  )}
                  {visibleColumns.stage &&
                    sortableHeader(
                      "Stage",
                      "stage",
                      columnWidths.stage,
                      "stage",
                    )}
                  {visibleColumns.score &&
                    sortableHeader(
                      jobId ? "Role match" : "Latest role match",
                      "score",
                      columnWidths.score,
                      "score",
                    )}
                  {visibleColumns.createdAt &&
                    sortableHeader(
                      "Added",
                      "createdAt",
                      columnWidths.createdAt,
                      "createdAt",
                    )}
                  <th className="w-28">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedCandidates.length ? (
                  sortedCandidates.map((candidate) => (
                    <tr key={candidate.id}>
                      <td data-label="Select">
                        <input
                          type="checkbox"
                          checked={selected.includes(candidate.id)}
                          onChange={() => toggleSelected(candidate.id)}
                          aria-label={`Select ${candidate.fullName || "candidate"}`}
                        />
                      </td>
                      <td data-label="Candidate" data-mobile-full="true">
                        <Link
                          to={`/candidates/${candidate.id}`}
                          className="font-medium text-ink hover:text-accent"
                        >
                          {candidate.fullName || "Name not found"}
                        </Link>
                        <p className="text-xs text-muted truncate">
                          {candidate.currentTitle ||
                            candidate.email ||
                            "Details not provided"}
                          {candidate.currentCompany
                            ? ` · ${candidate.currentCompany}`
                            : ""}
                        </p>
                      </td>
                      {visibleColumns.stage && (
                        <td data-label="Stage">
                          <select
                            aria-label={`Stage for ${candidate.fullName || "candidate"}`}
                            value={candidate.stage}
                            onChange={(event) =>
                              stageMutation.mutate({
                                id: candidate.id,
                                next: event.target.value,
                                expected: candidate.stage,
                              })
                            }
                            className="max-w-full text-xs border border-hairline rounded p-1.5 bg-white"
                            disabled={stageMutation.isPending}
                          >
                            {stageOptions.map((option) => (
                              <option key={option} value={option}>
                                {stageLabel(option)}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      {visibleColumns.score && (
                        <td data-label="Role match" className="num">
                          {candidate.score == null
                            ? "—"
                            : `${candidate.score}%`}
                        </td>
                      )}
                      {visibleColumns.createdAt && (
                        <td data-label="Added" className="text-muted">
                          {new Date(candidate.createdAt).toLocaleDateString()}
                        </td>
                      )}
                      <td data-label="Actions">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              savedMutation.mutate({
                                id: candidate.id,
                                isSaved: !candidate.isSaved,
                              })
                            }
                            disabled={savedMutation.isPending}
                            className={
                              candidate.isSaved
                                ? "text-accent"
                                : "text-muted hover:text-accent"
                            }
                            aria-label={
                              candidate.isSaved
                                ? `Unsave ${candidate.fullName || "candidate"}`
                                : `Save ${candidate.fullName || "candidate"}`
                            }
                            title={
                              candidate.isSaved
                                ? "Unsave candidate"
                                : "Save candidate"
                            }
                          >
                            <BookmarkCheck className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Permanently delete the profile for ${candidate.fullName || "this candidate"}? Resume files can be deleted separately in Resume Intelligence.`,
                                )
                              )
                                deleteCandidateMutation.mutate(candidate.id);
                            }}
                            disabled={deleteCandidateMutation.isPending}
                            className="text-red-600 hover:text-red-700"
                            aria-label={`Delete ${candidate.fullName || "candidate"} profile`}
                            title="Delete profile"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <Link
                            to={`/candidates/${candidate.id}`}
                            className="text-muted hover:text-accent"
                            aria-label={`Open ${candidate.fullName || "candidate"}`}
                          >
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={
                        2 +
                        Number(visibleColumns.stage) +
                        Number(visibleColumns.score) +
                        Number(visibleColumns.createdAt) +
                        2
                      }
                      className="text-center py-10 text-sm text-muted"
                    >
                      <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      No candidates match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted mt-3">
            Sort applies to the current page. Drag a column edge to resize, or
            focus it and use the arrow keys.
          </p>
        </section>
      ) : (
        <div
          className="flex gap-3 overflow-x-auto pb-3"
          aria-label="Candidate pipeline Kanban board"
        >
          {columns.map((column, stageIndex) => (
            <section
              key={column.stage}
              className="w-[260px] shrink-0 bg-tint/60 border border-hairline rounded-md p-2"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData("text/candidate-id");
                if (id)
                  stageMutation.mutate({
                    id,
                    next: column.stage,
                    expected: candidates.find(
                      (candidate) => candidate.id === id,
                    )?.stage,
                  });
              }}
            >
              <header className="flex items-center justify-between p-2">
                <h2 className="text-xs font-semibold">
                  {stageLabel(column.stage)}
                </h2>
                <span className="text-xs text-muted num">
                  {column.candidates.length}
                </span>
              </header>
              <div className="space-y-2 min-h-16">
                {column.candidates.map((candidate) => (
                  <article
                    key={candidate.id}
                    draggable
                    onDragStart={(event) =>
                      event.dataTransfer.setData(
                        "text/candidate-id",
                        candidate.id,
                      )
                    }
                    className="bg-white border border-hairline rounded-md p-3 cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={selected.includes(candidate.id)}
                        onChange={() => toggleSelected(candidate.id)}
                        aria-label={`Select ${candidate.fullName || "candidate"}`}
                      />
                      <Link
                        to={`/candidates/${candidate.id}`}
                        className="text-sm font-medium hover:text-accent"
                      >
                        {candidate.fullName || "Name not found"}
                      </Link>
                    </div>
                    <p className="text-xs text-muted mt-1">
                      {candidate.currentTitle ||
                        candidate.email ||
                        "Details not found"}
                    </p>
                    <div className="flex items-center justify-between mt-3 gap-2">
                      <span className="text-xs num">
                        {candidate.score == null
                          ? "No score"
                          : `${candidate.score}% match`}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveByKeyboard(candidate, -1)}
                          disabled={stageIndex === 0 || stageMutation.isPending}
                          className="p-1 rounded border border-hairline hover:bg-tint disabled:opacity-30"
                          aria-label={`Move ${candidate.fullName || "candidate"} to previous stage`}
                          title="Move to previous stage"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveByKeyboard(candidate, 1)}
                          disabled={
                            stageIndex === stageOptions.length - 1 ||
                            stageMutation.isPending
                          }
                          className="p-1 rounded border border-hairline hover:bg-tint disabled:opacity-30"
                          aria-label={`Move ${candidate.fullName || "candidate"} to next stage`}
                          title="Move to next stage"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <select
                      aria-label={`Move ${candidate.fullName || "candidate"} to a specific stage`}
                      value={candidate.stage}
                      onChange={(event) =>
                        stageMutation.mutate({
                          id: candidate.id,
                          next: event.target.value,
                          expected: candidate.stage,
                        })
                      }
                      className="w-full mt-2 text-[11px] border border-hairline rounded p-1 bg-white"
                    >
                      {stageOptions.map((option) => (
                        <option key={option} value={option}>
                          {stageLabel(option)}
                        </option>
                      ))}
                    </select>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {data && data.total > 0 && (
        <nav
          className="flex flex-col sm:flex-row items-center justify-between gap-3"
          aria-label="Candidate result pages"
        >
          <p className="text-xs text-muted">
            Showing {(page - 1) * 100 + 1}–{Math.min(page * 100, data.total)} of{" "}
            {data.total} candidates
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={page <= 1 || isLoading}
              onClick={() => {
                setPage((current) => Math.max(1, current - 1));
                setSelected([]);
              }}
            >
              Previous
            </button>
            <span className="text-xs text-muted num">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn-secondary"
              disabled={page >= totalPages || isLoading}
              onClick={() => {
                setPage((current) => Math.min(totalPages, current + 1));
                setSelected([]);
              }}
            >
              Next
            </button>
          </div>
        </nav>
      )}

      {(savedMutation.isError || deleteCandidateMutation.isError) && (
        <p className="text-sm text-red-600" role="alert">
          {deleteCandidateMutation.isError
            ? deleteCandidateMutation.error instanceof Error
              ? deleteCandidateMutation.error.message
              : "Could not delete candidate profile."
            : "Could not update saved candidate status."}
        </p>
      )}
      {stageMutation.isError && (
        <p className="text-sm text-red-600" role="alert">
          {stageMutation.error instanceof Error
            ? stageMutation.error.message
            : "Stage update failed."}
        </p>
      )}
      {undo && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-ink text-white rounded-md px-4 py-3 shadow-lg">
          <span className="text-sm">Updated {undo.name}</span>
          <button
            onClick={() => {
              stageMutation.mutate({
                id: undo.id,
                next: undo.previous,
                expected: undo.current,
                undoing: true,
              });
              setUndo(null);
            }}
            className="text-sm underline"
          >
            Undo
          </button>
          <button
            onClick={() => setUndo(null)}
            aria-label="Dismiss undo"
            className="text-white/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {bulkUndo && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-ink text-white rounded-md px-4 py-3 shadow-lg">
          <span className="text-sm">Updated {bulkUndo.count} candidates</span>
          <button
            onClick={() => bulkUndoMutation.mutate()}
            disabled={bulkUndoMutation.isPending}
            className="text-sm underline disabled:opacity-50"
          >
            {bulkUndoMutation.isPending ? "Undoing…" : "Undo"}
          </button>
          <button
            onClick={() => setBulkUndo(null)}
            aria-label="Dismiss bulk undo"
            className="text-white/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {bulkUndoMutation.isError && (
        <p className="text-sm text-red-600" role="alert">
          {bulkUndoMutation.error instanceof Error
            ? bulkUndoMutation.error.message
            : "Could not undo the bulk update."}
        </p>
      )}

      {comparisonOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 p-3 grid place-items-center"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setComparisonOpen(false);
          }}
        >
          <section
            className="w-full max-w-4xl max-h-[85vh] overflow-y-auto bg-white rounded-lg border border-hairline p-5"
            ref={comparisonDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Candidate comparison"
          >
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-lg font-semibold">Candidate comparison</h2>
                <p className="text-xs text-muted">
                  Only fields that differ are shown. Match scores appear only
                  for the same evaluated job.
                </p>
              </div>
              <button
                onClick={() => setComparisonOpen(false)}
                aria-label="Close comparison"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {compareQuery.isLoading ? (
              <div className="h-32 animate-pulse bg-tint rounded" />
            ) : compareQuery.isError ? (
              <p className="text-sm text-red-600">
                Could not compare these candidate records.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th>Different field</th>
                        {comparedCandidates.map((candidate) => (
                          <th key={candidate.id}>
                            {candidate.fullName || "Name not found"}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonRows.length ? (
                        comparisonRows.map((row) => (
                          <tr key={row.label}>
                            <td className="font-medium text-ink">
                              {row.label}
                            </td>
                            {row.values.map((value, index) => (
                              <td
                                key={`${row.label}-${comparedCandidates[index]?.id}`}
                                className="bg-accent/[0.04]"
                              >
                                {value}
                              </td>
                            ))}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={comparedCandidates.length + 1}
                            className="py-6 text-center text-sm text-muted"
                          >
                            No differences were found in the available profile
                            fields.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <section className="rounded-md border border-hairline bg-tint p-3">
                  <div className="flex justify-between gap-2">
                    <h3 className="text-sm font-semibold">
                      Evidence-based comparison
                    </h3>
                    <span className="text-[11px] text-muted">
                      {compareQuery.data?.narrative.mode === "ai"
                        ? "AI-assisted"
                        : "Manual evidence summary"}
                    </span>
                  </div>
                  <p className="text-sm mt-2">
                    {compareQuery.data?.narrative.summary}
                  </p>
                  {compareQuery.data?.narrative.differences.length ? (
                    <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-muted">
                      {compareQuery.data.narrative.differences.map(
                        (item, index) => (
                          <li key={index}>{item}</li>
                        ),
                      )}
                    </ul>
                  ) : null}
                  {compareQuery.data?.narrative.verifyInInterview.length ? (
                    <div className="mt-3">
                      <p className="text-xs font-medium">
                        Points to verify in interview
                      </p>
                      <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-muted">
                        {compareQuery.data.narrative.verifyInInterview.map(
                          (item, index) => (
                            <li key={index}>{item}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  ) : null}
                  <p className="text-[11px] text-muted mt-3">
                    Scores support human review. They do not decide outcomes.
                  </p>
                </section>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
