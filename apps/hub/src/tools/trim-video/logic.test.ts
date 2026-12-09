import { describe, expect, it } from "vitest";
import { preciseTime, trimCommands, trimmedName, trimRange } from "./logic.ts";

const FPS = 30;
/** 3.5 seconds at 30 fps, shown as 0:03.500. */
const FRAMES = 105;

describe("preciseTime", () => {
  it("shows thousandths, rounded down, and hours from an hour on", () => {
    expect(preciseTime(0)).toBe("0:00.000");
    expect(preciseTime(3.5)).toBe("0:03.500");
    expect(preciseTime(100 / (30_000 / 1_001))).toBe("0:03.336");
    expect(preciseTime(65.25)).toBe("1:05.250");
    expect(preciseTime(3_723.5)).toBe("1:02:03.500");
  });
});

describe("trimRange", () => {
  it("reads the start and end as whole frames", () => {
    expect(trimRange("1", "2.5", FRAMES, FPS)).toEqual({ ok: true, start: 30, end: 75 });
    expect(trimRange("0:00", "0:03.500", FRAMES, FPS)).toEqual({ ok: true, start: 0, end: 105 });
    // 1.02 seconds is 30.6 frames: the nearest is 31.
    expect(trimRange("1.02", "2", FRAMES, FPS)).toEqual({ ok: true, start: 31, end: 60 });
  });

  it("reaches the last frame when the end typed is the length shown, at every rate", () => {
    for (const fps of [24, 25, 30_000 / 1_001, 30, 50, 60_000 / 1_001, 60, 120]) {
      for (let frames = 1; frames <= 400; frames += 1) {
        const range = trimRange("0", preciseTime(frames / fps), frames, fps);
        expect(range, `${frames} frames at ${fps} fps`).toEqual({
          ok: true,
          start: 0,
          end: frames,
        });
      }
    }
  });

  it("trims a video of one frame, and keeps a single frame of a longer one", () => {
    expect(trimRange("0", preciseTime(1 / 30), 1, 30)).toEqual({ ok: true, start: 0, end: 1 });
    expect(trimRange("2", "2.034", FRAMES, FPS)).toEqual({ ok: true, start: 60, end: 61 });
  });

  it("refuses a time past the end exactly, with no allowance", () => {
    expect(trimRange("0", "3.5001", FRAMES, FPS)).toEqual({
      ok: false,
      error: "The end is after the video's end, at 0:03.500.",
    });
    expect(trimRange("3.5", "3.5", FRAMES, FPS)).toEqual({
      ok: false,
      error: "The start is at or after the video's end, at 0:03.500.",
    });
    expect(trimRange("4", "5", FRAMES, FPS)).toMatchObject({ ok: false });
  });

  it("refuses a range that's backwards, or under a frame", () => {
    expect(trimRange("2", "1", FRAMES, FPS)).toEqual({
      ok: false,
      error: "The end must be after the start, by at least one frame.",
    });
    expect(trimRange("1", "1.01", FRAMES, FPS)).toMatchObject({ ok: false });
    // Within half a frame of the end, the start lands on it: nothing would be left.
    expect(trimRange("3.49", "3.5", FRAMES, FPS)).toMatchObject({ ok: false });
  });

  it("says which time doesn't read", () => {
    expect(trimRange("soon", "2", FRAMES, FPS)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^The start doesn't read/),
    });
    expect(trimRange("1", "", FRAMES, FPS)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^The end is empty/),
    });
  });
});

describe("trimCommands", () => {
  it("deletes what's after the range, then what's before it", () => {
    expect(trimCommands({ start: 30, end: 75 }, FRAMES)).toEqual([
      { type: "video.deleteRange", start: 75, end: 105, keys: [] },
      { type: "video.deleteRange", start: 0, end: 30, keys: [] },
    ]);
  });

  it("deletes nothing at an end the range reaches", () => {
    expect(trimCommands({ start: 0, end: 75 }, FRAMES)).toEqual([
      { type: "video.deleteRange", start: 75, end: 105, keys: [] },
    ]);
    expect(trimCommands({ start: 30, end: 105 }, FRAMES)).toEqual([
      { type: "video.deleteRange", start: 0, end: 30, keys: [] },
    ]);
    expect(trimCommands({ start: 0, end: 105 }, FRAMES)).toEqual([]);
  });
});

describe("trimmedName", () => {
  it("names the new video after the old, in the container written", () => {
    expect(trimmedName("beach day.mov", "mp4")).toBe("beach day-trimmed.mp4");
    expect(trimmedName("beach day.mov", "webm")).toBe("beach day-trimmed.webm");
  });
});
