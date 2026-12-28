// Client build: bundles client/index.html (React + Tailwind) into
// client/dist/, a static site (GitHub Pages serves it; `bun run dev`
// serves it locally).

import { rm } from "node:fs/promises";
import { join } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

process.chdir(join(import.meta.dir, ".."));
await rm("./client/dist", { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: ["./client/index.html"],
  outdir: "./client/dist",
  minify: true,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  // Everything flat in dist/, so the relative URLs Bun writes into the
  // HTML, JS, and CSS point straight at the files.
  naming: {
    asset: "[name]-[hash].[ext]",
    chunk: "[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("client build failed; see logged diagnostics");
}
console.log("Built client/dist");
