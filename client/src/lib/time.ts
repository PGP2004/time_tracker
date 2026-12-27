// Shared time/date helpers and the category palette.
import type { Entry } from "../api";
import { DEFAULT_CATEGORIES } from "../../../server/src/categories";

// The default category list and the settings swatches live in
// server/src/categories.ts, shared with the server actions and
// the local server; re-exported here for the components.
export { COLOR_SWATCHES } from "../../../server/src/categories";
export const CATEGORIES: readonly string[] = DEFAULT_CATEGORIES;

/** One row of the day list: a filled block, or a single empty hour. */
export type Segment = { start: number; end: number; entry: Entry | null };

// Each category gets its own color from the Google Antigravity
// UI/brand scheme: the mark's blue, green, red, and yellow, plus
// the purple and pink from its gradient. The color lives on the
// box, not the text: day-view box border, picker chip border, and
// the stats bar wear it while labels stay the normal text color.
// Custom categories hash into the same six-color palette.
const CATEGORY_COLORS: Record<string, string> = {
  Work: "#3186ff", // Antigravity blue
  Sleep: "#a259ff", // gradient purple
  Social: "#ff5fa2", // gradient pink
  Scroll: "#f94543", // Antigravity red
  Read: "#fabc12", // Antigravity yellow
  Exercise: "#08b962", // Antigravity green
};
const CATEGORY_PALETTE = ["#3186ff", "#a259ff", "#ff5fa2", "#f94543", "#fabc12", "#08b962"];

export function categoryColor(category: string): string {
  const known = CATEGORY_COLORS[category];
  if (known) return known;
  let hash = 0;
  for (const ch of category) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return CATEGORY_PALETTE[hash % CATEGORY_PALETTE.length] ?? "#3186ff";
}

export function fmt(minutes: number): string {
  if (minutes === 0) return "0h";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

// Compact decimal hours for the tqdm right-hand column, so the
// n/total pair shares one unit: "18h/40h", "7.5h/40h".
export function fmtHours(minutes: number): string {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
}

// tqdm-style bar: filled block cells, one partial cell for the
// remainder, dashes for the rest — "▉▉▉▉▌------" between pipes.
// PixelCode has no full block (█), so a full cell is ▉ and the
// partials step in sixths, matching the font's own glyph widths
// (▎ ▍ ▌ ▊ ▉ = 1/6 … 5/6 of a cell), all in-font and mono-width.
const TQDM_PARTIALS = ["", "▎", "▍", "▌", "▊", "▉"];
export function tqdmBar(fraction: number, cells: number): { filled: string; empty: string } {
  const sixths = Math.min(
    cells * 6,
    Math.max(fraction > 0 ? 1 : 0, Math.round(fraction * cells * 6)),
  );
  const full = Math.floor(sixths / 6);
  const partial = TQDM_PARTIALS[sixths % 6] ?? "";
  const used = full + (partial ? 1 : 0);
  return {
    filled: "▉".repeat(full) + partial,
    empty: "-".repeat(Math.max(0, cells - used)),
  };
}

export function dateStr(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

export function addDays(value: string, days: number): string {
  const d = parseDate(value);
  d.setDate(d.getDate() + days);
  return dateStr(d);
}

// Time Log 2's compact a/p clock: 12a, 9a, 12p, 4p.
export function hourLabel(h: number): string {
  const hour = ((h % 24) + 24) % 24;
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

