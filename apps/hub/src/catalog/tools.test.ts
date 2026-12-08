import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATEGORIES, matchesQuery, searchText, TOOLS, toolPath, toolsIn } from "./tools.ts";

const toolsDir = new URL("../tools/", import.meta.url);

/** The folders under `src/tools/` with a `Tool.tsx`: one per tool page. */
function componentFolders(): string[] {
  return readdirSync(toolsDir, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/Tool.tsx`, toolsDir)),
    )
    .map((entry) => entry.name)
    .sort();
}

describe("the catalogue", () => {
  it("has exactly one entry per tool component, and one component per entry", () => {
    expect(TOOLS.map(({ slug }) => slug).sort()).toEqual(componentFolders());
  });

  it("gives every tool a lowercase, hyphenated slug of its own", () => {
    const slugs = TOOLS.map(({ slug }) => slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("lists no empty group", () => {
    for (const { id } of CATEGORIES) expect(toolsIn(id).length, id).toBeGreaterThan(0);
  });

  it("puts each tool at /tools/<slug>/", () => {
    expect(toolPath("merge-pdf")).toBe("/tools/merge-pdf/");
  });
});

describe("matchesQuery", () => {
  const merge = TOOLS.find(({ slug }) => slug === "merge-pdf");
  if (!merge) throw new Error("The catalogue has no merge-pdf.");
  const text = searchText(merge);

  it("matches anything for nothing typed", () => {
    expect(matchesQuery(text, "")).toBe(true);
    expect(matchesQuery(text, "   ")).toBe(true);
  });

  it("finds a tool by its name, its line, its category and its keywords, in any case", () => {
    expect(matchesQuery(text, "MERGE")).toBe(true);
    expect(matchesQuery(text, "several")).toBe(true);
    expect(matchesQuery(text, "pdf")).toBe(true);
    expect(matchesQuery(text, "concatenate")).toBe(true);
  });

  it("needs every word typed", () => {
    expect(matchesQuery(text, "combine pdf")).toBe(true);
    expect(matchesQuery(text, "combine json")).toBe(false);
  });
});
