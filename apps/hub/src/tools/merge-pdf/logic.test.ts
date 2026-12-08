import { describe, expect, it } from "vitest";
import { mergePages, moveItem } from "./logic.ts";

describe("mergePages", () => {
  it("takes every page of each file, one file after another", () => {
    expect(
      mergePages([
        { id: "a", pageCount: 2 },
        { id: "b", pageCount: 1 },
      ]),
    ).toEqual([
      { source: "a", pageIndex: 0 },
      { source: "a", pageIndex: 1 },
      { source: "b", pageIndex: 0 },
    ]);
  });
});

describe("moveItem", () => {
  it("moves an item up or down, and keeps it within the list", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b"], 0, 9)).toEqual(["b", "a"]);
  });

  it("changes nothing for an item that isn't there", () => {
    expect(moveItem(["a", "b"], -1, 0)).toEqual(["a", "b"]);
  });
});
