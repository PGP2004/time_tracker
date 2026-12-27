// Category rules shared by the client and the server so they can't
// drift apart: built-in types, swatches, default colors, limits, and
// case-insensitive identity. Keep this module dependency-free.

/** Input length limits, enforced by the server and the client inputs. */
export const CATEGORY_MAX = 40;
export const NOTE_MAX = 200;

/** Built-in activity types, in picker order. */
export const DEFAULT_CATEGORIES = [
  "Work",
  "Sleep",
  "Social",
  "Scroll",
  "Read",
  "Exercise",
] as const;

// The discrete swatches offered in settings — no color wheel.
// Just ten, in the Gemini/Antigravity terminal-neon spirit: bright
// enough to glow as a box border on black, none so dark or pale
// that it gets hard to look at. The six category defaults are all
// in here. The server accepts exactly these values.
export const COLOR_SWATCHES = [
  { name: "red", color: "#f94543" },
  { name: "orange", color: "#ff8a3d" },
  { name: "yellow", color: "#fabc12" },
  { name: "lime", color: "#a3e635" },
  { name: "green", color: "#08b962" },
  { name: "cyan", color: "#22d3ee" },
  { name: "blue", color: "#3186ff" },
  { name: "purple", color: "#a259ff" },
  { name: "magenta", color: "#d946ef" },
  { name: "pink", color: "#ff5fa2" },
] as const;

export type SwatchColor = (typeof COLOR_SWATCHES)[number]["color"];

/** Just the swatch hex values, as a tuple for `z.enum(...)`. */
export const SWATCH_COLORS = COLOR_SWATCHES.map((s) => s.color) as [
  SwatchColor,
  ...SwatchColor[],
];

// Default box color per built-in type (Antigravity blue/green/red/
// yellow plus purple and pink from its gradient). Typed as swatches,
// so a default can't drift from the colors settings offers.
const DEFAULT_COLORS: Record<(typeof DEFAULT_CATEGORIES)[number], SwatchColor> = {
  Work: "#3186ff",
  Sleep: "#a259ff",
  Social: "#ff5fa2",
  Scroll: "#f94543",
  Read: "#fabc12",
  Exercise: "#08b962",
};
const PALETTE = Object.values(DEFAULT_COLORS);

/** Default color: the built-in's own, or a stable hash into the palette. */
export function categoryColor(category: string): string {
  if (Object.hasOwn(DEFAULT_COLORS, category)) {
    return DEFAULT_COLORS[category as keyof typeof DEFAULT_COLORS];
  }
  let hash = 0;
  for (const ch of category) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length] ?? DEFAULT_COLORS.Work;
}

/** Same name ignoring case. Category identity is case-insensitive. */
export function sameCategory(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
