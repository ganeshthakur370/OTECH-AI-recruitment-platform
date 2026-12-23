const numberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
});
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

export function formatNumber(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : numberFormatter.format(value);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

export function formatRelativeTime(
  value: string | Date | null | undefined,
  now = Date.now(),
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const deltaSeconds = Math.round((date.getTime() - now) / 1000);
  const absolute = Math.abs(deltaSeconds);
  const unit: Intl.RelativeTimeFormatUnit =
    absolute < 60
      ? "second"
      : absolute < 3600
        ? "minute"
        : absolute < 86400
          ? "hour"
          : absolute < 2592000
            ? "day"
            : absolute < 31536000
              ? "month"
              : "year";
  const amount =
    unit === "second"
      ? deltaSeconds
      : unit === "minute"
        ? Math.round(deltaSeconds / 60)
        : unit === "hour"
          ? Math.round(deltaSeconds / 3600)
          : unit === "day"
            ? Math.round(deltaSeconds / 86400)
            : unit === "month"
              ? Math.round(deltaSeconds / 2592000)
              : Math.round(deltaSeconds / 31536000);
  return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
    amount,
    unit,
  );
}
