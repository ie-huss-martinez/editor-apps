import { describe, expect, it } from "vitest";
import { rotatePages, turnedCount } from "./logic.ts";

describe("rotatePages", () => {
  it("turns each page by its own turn and keeps the others, in order", () => {
    expect(rotatePages("a", [0, 90, 0], 3)).toEqual([
      { source: "a", pageIndex: 0 },
      { source: "a", pageIndex: 1, rotation: 90 },
      { source: "a", pageIndex: 2 },
    ]);
  });

  it("carries a page's turn to the SDK as the clockwise degrees", () => {
    expect(rotatePages("a", [270, 180], 2).map(({ rotation }) => rotation)).toEqual([270, 180]);
  });

  it("leaves a page with no turn as it is", () => {
    expect(rotatePages("a", [90], 2)).toEqual([
      { source: "a", pageIndex: 0, rotation: 90 },
      { source: "a", pageIndex: 1 },
    ]);
  });
});

describe("turnedCount", () => {
  it("counts the pages that turn", () => {
    expect(turnedCount([0, 90, 0, 270])).toBe(2);
    expect(turnedCount([])).toBe(0);
  });
});
