import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requestPath, resolvePath } from "./resolve.ts";

let root: string;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "hub-preview-"));
  mkdirSync(path.join(root, "tools", "merge-pdf"), { recursive: true });
  writeFileSync(path.join(root, "index.html"), "home");
  writeFileSync(path.join(root, "tools", "merge-pdf", "index.html"), "merge");
  writeFileSync(path.join(root, "robots.txt"), "robots");
  writeFileSync(path.join(root, "_headers"), "/*\n  X-Test: 1\n");
  writeFileSync(path.join(root, "_redirects"), "");
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("resolvePath", () => {
  it("serves files, and a folder's index.html at its address with the last slash", () => {
    expect(resolvePath(root, "/robots.txt")).toEqual({
      kind: "file",
      file: path.join(root, "robots.txt"),
    });
    expect(resolvePath(root, "/")).toEqual({ kind: "file", file: path.join(root, "index.html") });
    expect(resolvePath(root, "/tools/merge-pdf/")).toEqual({
      kind: "file",
      file: path.join(root, "tools", "merge-pdf", "index.html"),
    });
  });

  it("redirects a folder's address without its last slash", () => {
    expect(resolvePath(root, "/tools/merge-pdf")).toEqual({
      kind: "redirect",
      location: "/tools/merge-pdf/",
    });
  });

  it("never redirects to another host, whatever slashes the path starts with", () => {
    for (const pathname of ["//tools/merge-pdf", "///tools/merge-pdf"]) {
      expect(resolvePath(root, pathname)).toEqual({
        kind: "redirect",
        location: "/tools/merge-pdf/",
      });
    }
  });

  it("puts no control character in a redirect's address", () => {
    // `/%0A%2F..%2Ftools%2Fmerge-pdf`, decoded: the line break would make
    // Node refuse the header and drop the server.
    expect(resolvePath(root, "/\n/../tools/merge-pdf")).toEqual({
      kind: "redirect",
      location: "/%0A/../tools/merge-pdf/",
    });
  });

  it("never serves Cloudflare's configuration files", () => {
    for (const pathname of ["/_headers", "//_headers", "/_redirects", "/tools/../_headers"]) {
      expect(resolvePath(root, pathname), pathname).toEqual({ kind: "missing" });
    }
  });

  it("finds nothing outside the build, or where there's nothing", () => {
    expect(resolvePath(root, "/../package.json")).toEqual({ kind: "missing" });
    expect(resolvePath(root, "/tools/")).toEqual({ kind: "missing" });
    expect(resolvePath(root, "/nope")).toEqual({ kind: "missing" });
  });
});

describe("requestPath", () => {
  it("reads a request's target as a decoded path, without its query", () => {
    expect(requestPath("/tools/merge-pdf/?q=1#x")).toBe("/tools/merge-pdf/");
    expect(requestPath("/a%0Ab")).toBe("/a\nb");
  });

  it("reads a target that starts with // as a path, not as another host", () => {
    expect(requestPath("//_headers")).toBe("//_headers");
    expect(requestPath("//tools/merge-pdf")).toBe("//tools/merge-pdf");
  });

  it("gives nothing for a target that can't be decoded", () => {
    expect(requestPath("/%E0")).toBeUndefined();
  });
});
