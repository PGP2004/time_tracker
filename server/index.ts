// Serves the built client and answers the action RPC
// (POST /actions with { action, args }), backed by a SQLite file.
//
//   bun run dev     build the client, then serve on :3000
//   bun run start   serve the existing client/dist build
//
// Env: PORT (default 3000), TIME_LOG_DB (default ./time-log.local.db)

import { existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { z } from "zod";
import { errorMessage, makeActions } from "../shared/actions";
import { sqliteStore } from "./store";

const distDir = join(import.meta.dir, "..", "client", "dist");
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT: ${process.env.PORT}`);
  process.exit(1);
}

const dbPath = process.env.TIME_LOG_DB ?? join(import.meta.dir, "..", "time-log.local.db");
const actionTable: Record<string, { handle: (raw: unknown) => Promise<unknown> }> =
  makeActions(sqliteStore(dbPath));
const requestBody = z.object({ action: z.string(), args: z.unknown().optional() });

async function handleAction(request: Request): Promise<Response> {
  const body = requestBody.safeParse(await request.json().catch(() => undefined));
  if (!body.success) {
    return Response.json({ message: "Expected { action, args } as JSON." }, { status: 400 });
  }
  const { action, args = {} } = body.data;
  const handler = Object.hasOwn(actionTable, action) ? actionTable[action] : undefined;
  if (!handler) {
    return Response.json({ message: `Unknown action: ${action}` }, { status: 404 });
  }
  try {
    return Response.json(await handler.handle(args));
  } catch (error) {
    return Response.json({ message: errorMessage(error) }, { status: 400 });
  }
}

function serveStatic(pathname: string): Response {
  let relative: string;
  try {
    relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const filePath = normalize(join(distDir, relative));
  if (!filePath.startsWith(distDir + sep) || !existsSync(filePath)) {
    // SPA fallback: unknown paths get the app shell.
    return new Response(Bun.file(join(distDir, "index.html")));
  }
  return new Response(Bun.file(filePath));
}

if (!existsSync(join(distDir, "index.html"))) {
  console.error("client/dist is missing — run `bun run build` first (or `bun run dev`).");
  process.exit(1);
}

Bun.serve({
  // Loopback only: the action endpoint is unauthenticated, so it
  // must not be reachable from other devices on the network.
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/actions") {
      if (request.method !== "POST") {
        return Response.json({ message: "Use POST." }, { status: 405 });
      }
      return handleAction(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }
    return serveStatic(url.pathname);
  },
});

console.log(`Time Log running at http://localhost:${port}`);
console.log(`Database: ${dbPath}`);
