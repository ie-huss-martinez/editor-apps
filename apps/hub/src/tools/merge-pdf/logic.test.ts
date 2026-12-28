import { describe, expect, it } from "vitest";
import { mergePages, moveItem, selectionAfterRemoval } from "./logic.ts";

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

  it("turns each page of a turned file more, and leaves the others", () => {
    expect(
      mergePages([
        { id: "a", pageCount: 2, turn: 90 },
        { id: "b", pageCount: 1, turn: 0 },
      ]),
    ).toEqual([
      { source: "a", pageIndex: 0, rotation: 90 },
      { source: "a", pageIndex: 1, rotation: 90 },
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

describe("selectionAfterRemoval", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("keeps another item selected", () => {
    expect(selectionAfterRemoval(items, "a", "c")).toBe("c");
  });

  it("moves to the item that takes the removed one's place, or the one before the last", () => {
    expect(selectionAfterRemoval(items, "b", "b")).toBe("c");
    expect(selectionAfterRemoval(items, "c", "c")).toBe("b");
  });

  it("selects a neighbour when nothing, or something no longer listed, was selected", () => {
    expect(selectionAfterRemoval(items, "a", null)).toBe("b");
    expect(selectionAfterRemoval(items, "a", "gone")).toBe("b");
  });

  it("selects nothing once the last item is gone", () => {
    expect(selectionAfterRemoval([{ id: "a" }], "a", "a")).toBeNull();
  });
});
