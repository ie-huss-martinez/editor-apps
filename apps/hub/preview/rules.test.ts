import { describe, expect, it } from "vitest";
import { headersFor, matches, parseHeaders } from "./rules.ts";

const FILE = `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'
  X-Content-Type-Options: nosniff

# Hashed files never change.
/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/pdf-sdk/1.2.3/*
  Cache-Control: public, max-age=31536000, immutable
`;

describe("parseHeaders", () => {
  it("reads each rule's path and headers, in order, skipping comments", () => {
    expect(parseHeaders(FILE)).toEqual([
      {
        pattern: "/*",
        headers: [
          ["Content-Security-Policy", "default-src 'none'; script-src 'self'"],
          ["X-Content-Type-Options", "nosniff"],
        ],
      },
      { pattern: "/_astro/*", headers: [["Cache-Control", "public, max-age=31536000, immutable"]] },
      {
        pattern: "/pdf-sdk/1.2.3/*",
        headers: [["Cache-Control", "public, max-age=31536000, immutable"]],
      },
    ]);
  });

  it("refuses a header before any rule, and a line it can't read", () => {
    expect(() => parseHeaders("  X-Frame-Options: DENY\n")).toThrow(SyntaxError);
    expect(() => parseHeaders("/*\n  not a header\n")).toThrow(/line 2/);
  });
});

describe("matches", () => {
  it("lets * stand for anything, and nothing else", () => {
    expect(matches("/*", "/")).toBe(true);
    expect(matches("/*", "/tools/merge-pdf/")).toBe(true);
    expect(matches("/_astro/*", "/_astro/a.js")).toBe(true);
    expect(matches("/_astro/*", "/tools/")).toBe(false);
    expect(matches("/pdf-sdk/1.2.3/*", "/pdf-sdk/1x2y3/a.wasm")).toBe(false);
    expect(matches("/robots.txt", "/robots.txt")).toBe(true);
    expect(matches("/robots.txt", "/robots.txt.bak")).toBe(false);
  });

  it("lets * cover a line break, which a decoded path such as /a%0Ab holds", () => {
    expect(matches("/*", "/a\nb")).toBe(true);
    expect(matches("/_astro/*", "/_astro/a\r\n.js")).toBe(true);
  });
});

describe("headersFor", () => {
  const rules = parseHeaders(FILE);

  it("gives a page the site-wide headers only", () => {
    expect(headersFor(rules, "/tools/merge-pdf/")).toEqual({
      "content-security-policy": "default-src 'none'; script-src 'self'",
      "x-content-type-options": "nosniff",
    });
  });

  it("adds the rules that cover an asset", () => {
    expect(headersFor(rules, "/_astro/a.js")).toMatchObject({
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    });
  });

  it("joins a header two rules set", () => {
    const twice = parseHeaders("/*\n  Link: <a>\n/a\n  Link: <b>\n");
    expect(headersFor(twice, "/a")).toEqual({ link: "<a>, <b>" });
  });
});
