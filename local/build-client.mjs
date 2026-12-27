// Standalone client build for running Time Log on your own
// computer (`bun run dev` / `bun run build:client:local`).
//
// In Muse, `client/build.mjs` delegates to the SDK's build
// helper, which only runs inside Muse's build pipeline. This
// script does the equivalent Bun.build directly — same entry,
// output folder, asset naming, and production defines — so the
// app can be built anywhere Bun runs. It never publishes
// anything; it just writes `client/dist/` for `local/server.ts`
// to serve.

import { readFile, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const rootDir = join(import.meta.dir, "..");
process.chdir(rootDir);

const platformVersion = await readFile("./space.json", "utf8")
  .then((text) => JSON.parse(text).platformVersion)
  .catch(() => undefined);

await rm("./client/dist", { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: ["./client/index.html"],
  outdir: "./client/dist",
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __HATCH_SPACE_PLATFORM_VERSION__: JSON.stringify(
      typeof platformVersion === "number" ? platformVersion : 0,
    ),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("local client build failed; see logged diagnostics");
}

// Bun emits imported-asset URLs as bare `./<name>-<hash>.<ext>`
// even though the files land under `assets/`; re-prefix them so
// the local server (and browser) resolve the real paths.
const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) await Bun.write(output.path, text);
}

console.log("Built client/dist");
