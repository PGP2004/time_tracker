// Local preview of the built site (`bun run dev`): serves client/dist
// on http://localhost:3000. The deployed site is the same files on
// GitHub Pages.

import { existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";

const distDir = join(import.meta.dir, "dist");
const port = Number(process.env.PORT ?? 3000);

Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch(request) {
    const { pathname } = new URL(request.url);
    const filePath = normalize(join(distDir, pathname === "/" ? "index.html" : pathname));
    if (!filePath.startsWith(distDir + sep) || !existsSync(filePath)) {
      return new Response("Not found", { status: 404 });
    }
    return new Response(Bun.file(filePath));
  },
});
console.log(`Time Log preview at http://localhost:${port}`);
