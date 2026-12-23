import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Bell,
  Check,
  AlertCircle,
  CheckCircle,
  AlertTriangle,
  Info,
} from "lucide-react";
import { api } from "@/lib/api";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  link?: string | null;
};
const typeIcons = {
  INFO: Info,
  SUCCESS: CheckCircle,
  WARNING: AlertTriangle,
  ERROR: AlertCircle,
  BATCH_PROGRESS: Bell,
  STAGE_CHANGE: Check,
  INTERVIEW: Bell,
  AI: Info,
};

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "READ">("ALL");
  const { data, isLoading, isError, refetch } = useQuery<{
    notifications: NotificationItem[];
    unreadCount: number;
  }>({
    queryKey: ["notifications"],
    queryFn: () =>
      api
        .get<{ notifications: NotificationItem[]; unreadCount: number }>(
          "/notifications",
        )
        .then((r) => r.data),
  });
  const markAll = useMutation({
    mutationFn: () => api.patch("/notifications/mark-all-read", {}),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/mark-read/${id}`, {}),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  if (isLoading) return <div className="card h-64 animate-pulse" />;
  if (isError)
    return (
      <section className="card">
        <p className="text-sm text-muted">Notifications could not be loaded.</p>
        <button
          onClick={() => void refetch()}
          className="text-sm text-accent mt-2"
        >
          Retry
        </button>
      </section>
    );
  const allNotifications = data?.notifications ?? [];
  const notifications = allNotifications.filter(
    (item) =>
      filter === "ALL" || (filter === "UNREAD" ? !item.read : item.read),
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <p className="text-sm text-muted mt-1">
            {data?.unreadCount ?? 0} unread updates in your workspace.
          </p>
        </div>
        <button
          onClick={() => markAll.mutate()}
          disabled={!data?.unreadCount || markAll.isPending}
          className="btn-secondary"
        >
          {markAll.isPending ? "Updating…" : "Mark all read"}
        </button>
      </div>
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <p className="text-xs text-muted">
            Showing {notifications.length} of {allNotifications.length} recent
            notifications
          </p>
          <select
            aria-label="Filter notifications"
            value={filter}
            onChange={(event) => setFilter(event.target.value as typeof filter)}
            className="input-base w-auto"
          >
            <option value="ALL">All updates</option>
            <option value="UNREAD">Unread</option>
            <option value="READ">Read</option>
          </select>
        </div>
        {notifications.length ? (
          <div className="divide-y divide-hairline">
            {notifications.map((item) => {
              const Icon =
                typeIcons[item.type as keyof typeof typeIcons] ?? Bell;
              return (
                <article
                  key={item.id}
                  className={`py-4 first:pt-0 last:pb-0 flex items-start gap-3 ${item.read ? "" : ""}`}
                >
                  <span
                    className={`mt-0.5 p-2 rounded-md ${item.read ? "bg-tint text-muted" : "bg-accent/10 text-accent"}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-medium">{item.title}</h2>
                      <time
                        className="text-xs text-muted"
                        title={new Date(item.createdAt).toLocaleString()}
                      >
                        {new Date(item.createdAt).toLocaleString()}
                      </time>
                    </div>
                    <p className="text-sm text-muted mt-1">{item.body}</p>
                  </div>
                  {!item.read && (
                    <button
                      onClick={() => markRead.mutate(item.id)}
                      disabled={markRead.isPending}
                      aria-label="Mark notification as read"
                      title="Mark as read"
                      className="p-2 rounded hover:bg-tint text-accent"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10">
            <Bell className="w-8 h-8 mx-auto text-muted mb-3" />
            <p className="text-sm text-muted">
              No notifications yet. Workspace updates will appear here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
