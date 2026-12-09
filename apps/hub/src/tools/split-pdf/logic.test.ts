import { describe, expect, it } from "vitest";
import { byteLength } from "../pdf/pages.ts";
import { extractName, extractPages } from "./logic.ts";

describe("extractPages", () => {
  it("turns page numbers into the source's page indexes", () => {
    expect(extractPages("a", [1, 3])).toEqual([
      { source: "a", pageIndex: 0 },
      { source: "a", pageIndex: 2 },
    ]);
  });
});

describe("extractName", () => {
  it("names the pages taken", () => {
    expect(extractName("report.pdf", [1, 2, 3, 7])).toBe("report-pages-1-3_7.pdf");
  });

  it("ends a list too long for a file name with _etc, at a whole range, within 255 bytes", () => {
    // Every other page of 2,000: a thousand ranges.
    const pages = Array.from({ length: 1000 }, (_, index) => index * 2 + 1);
    const name = extractName(`${"é".repeat(200)}.pdf`, pages);
    expect(byteLength(name)).toBeLessThanOrEqual(255);
    expect(name).toMatch(/-pages-1_3_5_7_(\d+_)+etc\.pdf$/);
    const kept = /-pages-(.*)_etc\.pdf$/.exec(name)?.[1]?.split("_").map(Number) ?? [];
    expect(kept).toEqual(pages.slice(0, kept.length));
  });
});
