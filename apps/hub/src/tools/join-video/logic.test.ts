import { describe, expect, it } from "vitest";
import { joinedName, selectionAfterRemoval, shapeNote, totalSeconds } from "./logic.ts";

const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("selectionAfterRemoval", () => {
  it("keeps another item selected", () => {
    expect(selectionAfterRemoval(items, "a", "c")).toBe("c");
  });

  it("moves to the item that took the removed one's place, or the one before at the end", () => {
    expect(selectionAfterRemoval(items, "a", "a")).toBe("b");
    expect(selectionAfterRemoval(items, "c", "c")).toBe("b");
  });

  it("selects nothing once the list is empty", () => {
    expect(selectionAfterRemoval([{ id: "a" }], "a", "a")).toBeNull();
  });
});

describe("the joined video", () => {
  it("is named for its container, and as long as its parts together", () => {
    expect(joinedName("mp4")).toBe("joined.mp4");
    expect(joinedName("webm")).toBe("joined.webm");
    expect(totalSeconds([{ seconds: 1 }, { seconds: 0.5 }, { seconds: 0.25 }])).toBe(1.75);
  });

  it("says when the videos differ in shape, and not when they're only another size", () => {
    expect(
      shapeNote([
        { width: 320, height: 180 },
        { width: 1920, height: 1080 },
      ]),
    ).toBeUndefined();
    expect(
      shapeNote([
        { width: 320, height: 180 },
        { width: 180, height: 320 },
      ]),
    ).toBe(
      "The videos aren't all the same shape. Each is fitted inside the first one's 320 × 180 picture, with black bars where its shape differs.",
    );
    expect(shapeNote([])).toBeUndefined();
  });
});
