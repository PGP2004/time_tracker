// Date and duration formatting. Dates are local `YYYY-MM-DD`
// strings and hours are 0–23 — no timezone conversion anywhere.

export function fmt(minutes: number): string {
  if (minutes === 0) return "0h";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

/** Decimal hours, so a pair shares one unit: "18h/40h", "7.5h/40h". */
export function fmtHours(minutes: number): string {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
}

export function dateStr(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses as local midnight (the `T00:00:00` keeps it out of UTC). */
export function parseDate(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

export function addDays(value: string, days: number): string {
  const d = parseDate(value);
  d.setDate(d.getDate() + days);
  return dateStr(d);
}

/** Compact a/p clock: 12a, 9a, 12p, 4p. */
export function hourLabel(h: number): string {
  const hour = ((h % 24) + 24) % 24;
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

/** "Dec 26", with the year only when it differs from `relativeToYear`. */
export function shortDate(day: string, relativeToYear: number): string {
  const d = parseDate(day);
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() === relativeToYear ? {} : { year: "numeric" }),
  });
}
