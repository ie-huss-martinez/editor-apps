import { describe, expect, it } from "vitest";
import { rotatePages } from "./logic.ts";

describe("rotatePages", () => {
  it("turns the pages listed and keeps the others, in order", () => {
    expect(rotatePages("a", 3, [2], "right")).toEqual([
      { source: "a", pageIndex: 0 },
      { source: "a", pageIndex: 1, rotation: 90 },
      { source: "a", pageIndex: 2 },
    ]);
  });

  it("turns left as three quarter turns clockwise, and upside down as a half turn", () => {
    expect(rotatePages("a", 1, [1], "left")[0]?.rotation).toBe(270);
    expect(rotatePages("a", 1, [1], "half")[0]?.rotation).toBe(180);
  });
});
