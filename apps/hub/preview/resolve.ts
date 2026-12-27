import { existsSync, statSync } from "node:fs";
import path from "node:path";

/** What the preview answers for a path, as Cloudflare's static assets do. */
export type Resolution =
  | { readonly kind: "file"; readonly file: string }
  | { readonly kind: "redirect"; readonly location: string }
  | { readonly kind: "missing" };

/**
 * Files in the build that configure Cloudflare and are never served:
 * Cloudflare reads them, and answers their addresses with a 404.
 */
const CONFIGURATION = new Set(["_headers", "_redirects"]);

/**
 * The decoded path of a request's target, such as `/tools/x/` from
 * `/tools/x/?q=1`, or `undefined` for one that can't be decoded. The target
 * is read as a path even when it starts with `//`, which `new URL(target,
 * base)` would read as another host.
 */
export function requestPath(target: string): string | undefined {
  try {
    return decodeURIComponent(new URL(`http://localhost${target}`).pathname);
  } catch {
    return undefined;
  }
}

function isFile(file: string): boolean {
  return existsSync(file) && statSync(file).isFile();
}

/**
 * Resolves a decoded request path against the build in `root`: a file, a
 * folder's `index.html` at its address with the last slash, a redirect to
 * that address from the one without it, or nothing, never outside `root`
 * and never Cloudflare's own configuration files.
 *
 * Leading slashes are collapsed first, so `//tools/x` is `/tools/x`, and a
 * redirect's `Location` is always a path on this site, never `//host/…`.
 */
export function resolvePath(root: string, pathname: string): Resolution {
  const clean = `/${pathname.replace(/^\/+/, "")}`;
  const file = path.join(root, clean);
  const relative = path.relative(root, file);
  if (relative.startsWith("..") || path.isAbsolute(relative) || CONFIGURATION.has(relative)) {
    return { kind: "missing" };
  }
  if (clean.endsWith("/")) {
    const index = path.join(file, "index.html");
    return isFile(index) ? { kind: "file", file: index } : { kind: "missing" };
  }
  if (isFile(file)) return { kind: "file", file };
  if (isFile(path.join(file, "index.html"))) {
    // Encoded, so a header never holds a raw control character from the path.
    return { kind: "redirect", location: encodeURI(`${clean}/`) };
  }
  return { kind: "missing" };
}
