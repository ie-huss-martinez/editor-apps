import { describe, expect, it } from "vitest";
import { JOINED_NAME, moveItem, totalSeconds } from "./logic.ts";

describe("Join Audio", () => {
  it("adds up the recordings' lengths", () => {
    expect(totalSeconds([])).toBe(0);
    expect(totalSeconds([{ seconds: 1.5 }, { seconds: 2.25 }])).toBe(3.75);
  });

  it("reorders the list as the person moves a recording", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 5)).toEqual(["b", "c", "a"]);
  });

  it("names the joined file without the sources' names", () => {
    expect(JOINED_NAME).toBe("joined.wav");
  });
});
