import { describe, expect, it } from "vitest";
import {
  allPages,
  byteLength,
  describePages,
  fitBytes,
  listedPages,
  outputName,
  pageCountText,
  parsePageList,
  togglePageInList,
  turnBy,
} from "./pages.ts";

describe("parsePageList", () => {
  it("reads long pasted text in linear time", () => {
    // Both took over a second with the earlier, backtracking patterns.
    const started = performance.now();
    expect(parsePageList(`1${" ".repeat(40_000)}2`, 10)).toEqual({ ok: true, pages: [1, 2] });
    expect(parsePageList(`${"1".repeat(10_000)}x`, 10).ok).toBe(false);
    expect(performance.now() - started).toBeLessThan(200);
  });

  it("reads pages and ranges, once each, in the document's order", () => {
    expect(parsePageList("7, 1-3, 2", 10)).toEqual({ ok: true, pages: [1, 2, 3, 7] });
  });

  it("accepts spaces, semicolons and en dashes", () => {
    expect(parsePageList(" 1 - 2 ; 4–5 9 ", 10)).toEqual({ ok: true, pages: [1, 2, 4, 5, 9] });
  });

  it("reads open ranges to the last page and from the first", () => {
    expect(parsePageList("8-", 10)).toEqual({ ok: true, pages: [8, 9, 10] });
    expect(parsePageList("-2", 10)).toEqual({ ok: true, pages: [1, 2] });
  });

  it("refuses nothing, words, a lone dash, and page 0", () => {
    expect(parsePageList("  ", 3)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Enter the pages/),
    });
    expect(parsePageList("one", 3)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/“one”/),
    });
    expect(parsePageList("-", 3)).toMatchObject({ ok: false });
    expect(parsePageList("1-2-3", 3)).toMatchObject({ ok: false });
    expect(parsePageList("0", 3)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/no page 0/),
    });
  });

  it("refuses pages past the end, and says how many there are", () => {
    expect(parsePageList("2-12", 10)).toEqual({
      ok: false,
      error: "There's no page 12: this PDF has 10 pages.",
    });
  });

  it("refuses a range that goes backwards, and says how to write it", () => {
    expect(parsePageList("5-2", 10)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/2-5/),
    });
  });

  it("checks a huge range against the page count before listing it", () => {
    expect(parsePageList("1-999999999999", 5)).toMatchObject({ ok: false });
  });
});

describe("describePages", () => {
  it("joins runs into ranges", () => {
    expect(describePages([1, 2, 3, 7, 9, 10])).toBe("1-3, 7, 9-10");
    expect(describePages([4])).toBe("4");
    expect(describePages([])).toBe("");
  });
});

describe("listedPages and togglePageInList", () => {
  it("reads the pages a typed list names, none while it doesn't read", () => {
    expect([...listedPages("1-2, 5", 5)]).toEqual([1, 2, 5]);
    expect(listedPages("", 5).size).toBe(0);
    expect(listedPages("2-9", 5).size).toBe(0);
  });

  it("adds a page that isn't listed, and takes out one that is, in order", () => {
    expect(togglePageInList("1, 3", 5, 2)).toBe("1-3");
    expect(togglePageInList("1-3", 5, 2)).toBe("1, 3");
    expect(togglePageInList("", 5, 4)).toBe("4");
    expect(togglePageInList("4", 5, 4)).toBe("");
  });

  it("starts the list again from the page when it doesn't read", () => {
    expect(togglePageInList("1-x", 5, 3)).toBe("3");
  });
});

describe("turnBy", () => {
  it("turns clockwise or back, within a full turn", () => {
    expect(turnBy(0, 90)).toBe(90);
    expect(turnBy(270, 90)).toBe(0);
    expect(turnBy(0, -90)).toBe(270);
    expect(turnBy(90, -180)).toBe(270);
  });
});

describe("allPages and pageCountText", () => {
  it("lists every page and counts them in words", () => {
    expect(allPages(3)).toEqual([1, 2, 3]);
    expect(pageCountText(1)).toBe("1 page");
    expect(pageCountText(1200)).toBe("1,200 pages");
  });
});

describe("outputName", () => {
  it("adds the suffix to the name without its extension", () => {
    expect(outputName("Report.PDF", "rotated")).toBe("Report-rotated.pdf");
    expect(outputName("scan", "edited")).toBe("scan-edited.pdf");
  });

  it("drops paths, reserved and control characters, and leading dots", () => {
    const rtlOverride = String.fromCharCode(0x202e);
    expect(outputName(`../a/b\\c${rtlOverride}fdp.exe.pdf`, "x")).toBe("a b c fdp.exe-x.pdf");
    expect(outputName(`a${String.fromCharCode(0)}b.pdf`, "x")).toBe("a b-x.pdf");
  });

  it("names a file that has no usable name", () => {
    expect(outputName(".pdf", "x")).toBe("document-x.pdf");
    expect(outputName("///", "x")).toBe("document-x.pdf");
  });

  it("keeps a long name short", () => {
    expect(outputName(`${"a".repeat(500)}.pdf`, "x")).toBe(`${"a".repeat(100)}-x.pdf`);
  });

  it("keeps a name within 255 bytes, whatever its characters, cutting none in two", () => {
    // Four bytes each in UTF-8: 100 characters would be 400 bytes.
    const name = outputName(`${"😀".repeat(300)}.pdf`, "z".repeat(300));
    expect(byteLength(name)).toBeLessThanOrEqual(255);
    expect(name).toBe(`${"😀".repeat(25)}-${"z".repeat(100)}.pdf`);
    expect(name).not.toContain("\uFFFD");
  });
});

describe("fitBytes", () => {
  it("cuts text to a number of bytes, between whole characters", () => {
    expect(fitBytes("abc", 2)).toBe("ab");
    expect(fitBytes("aé", 2)).toBe("a");
    expect(fitBytes("aé", 3)).toBe("aé");
    expect(fitBytes("😀😀", 7)).toBe("😀");
    expect(fitBytes("abc", 10)).toBe("abc");
  });
});
