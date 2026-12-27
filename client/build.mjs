// Client build: bundles client/index.html (React + Tailwind) into
// client/dist/.
//
//   bun client/build.mjs            for your own server (server/index.ts)
//   bun client/build.mjs --hosted   the hosted, one-account-per-person
//                                   version; needs SUPABASE_URL and
//                                   SUPABASE_ANON_KEY (public values)

import { rm } from "node:fs/promises";
import { join } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const rootDir = join(import.meta.dir, "..");
process.chdir(rootDir);

const hosted = process.argv.includes("--hosted");
const supabaseUrl = process.env.SUPABASE_URL ?? "";
const supabaseKey = process.env.SUPABASE_ANON_KEY ?? "";
if (hosted && (!supabaseUrl || !supabaseKey)) {
  throw new Error("--hosted needs SUPABASE_URL and SUPABASE_ANON_KEY set");
}

await rm("./client/dist", { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: ["./client/index.html"],
  outdir: "./client/dist",
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    "process.env.TIME_LOG_BACKEND": JSON.stringify(hosted ? "hosted" : "server"),
    "process.env.SUPABASE_URL": JSON.stringify(hosted ? supabaseUrl : ""),
    "process.env.SUPABASE_ANON_KEY": JSON.stringify(hosted ? supabaseKey : ""),
  },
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

console.log(`Built client/dist (${hosted ? "hosted" : "own server"})`);
