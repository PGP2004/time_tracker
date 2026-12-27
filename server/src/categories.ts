// Category constants shared by the client, the server actions,
// and the standalone local server (local/server.ts), so the three
// can't drift apart. This module must stay dependency-free: the
// local server imports it on a personal computer where
// @hatch/space-sdk may not be installed.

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
