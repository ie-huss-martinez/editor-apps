/**
 * Serves the build, `dist/`, as Cloudflare's static assets serve it in
 * production (`wrangler.jsonc`): each path with the headers `dist/_headers`
 * gives it, a folder's `index.html` at its address with the last slash, and
 * `404.html` with a 404 status for anything else, `_headers` included. The
 * browser tests run against it, under the real policy.
 *
 *     node preview/serve.ts [--port 4188]
 *
 * Build first. It listens on 127.0.0.1 only.
 */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { requestPath, resolvePath } from "./resolve.ts";
import { headersFor, parseHeaders } from "./rules.ts";

const { values } = parseArgs({ options: { port: { type: "string", default: "4188" } } });
const port = Number(values.port);
const root = fileURLToPath(new URL("../dist/", import.meta.url));
if (!existsSync(path.join(root, "_headers"))) {
  process.stderr.write(`There's no build with a _headers file in ${root}. Build first.\n`);
  process.exit(1);
}
const rules = parseHeaders(readFileSync(path.join(root, "_headers"), "utf8"));

/** The content types of the files the build writes. Production's come from Cloudflare. */
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".wasm": "application/wasm",
};

createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const pathname = requestPath(request.url ?? "/");
  if (pathname === undefined) {
    response.writeHead(400).end();
    return;
  }
  const resolved = resolvePath(root, pathname);
  if (resolved.kind === "redirect") {
    response.writeHead(307, { Location: resolved.location }).end();
    return;
  }
  const served = resolved.kind === "file" ? resolved.file : path.join(root, "404.html");
  response.writeHead(resolved.kind === "file" ? 200 : 404, {
    ...headersFor(rules, pathname),
    "content-type": TYPES[path.extname(served)] ?? "application/octet-stream",
  });
  response.end(request.method === "HEAD" ? undefined : readFileSync(served));
}).listen(port, "127.0.0.1", () => {
  process.stdout.write(`Serving ${root} at http://127.0.0.1:${port}/\n`);
});
