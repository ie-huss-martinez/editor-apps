import { describe, expect, it } from "vitest";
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
});
