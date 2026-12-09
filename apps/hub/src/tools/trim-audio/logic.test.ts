import { describe, expect, it } from "vitest";
import { trimCommands, trimmedName, trimRange } from "./logic.ts";

const RATE = 1_000;
/** 3.5 seconds at 1,000 Hz, shown as 0:03.50. */
const FRAMES = 3_500;

describe("trimRange", () => {
  it("reads the start and end as frames", () => {
    expect(trimRange("1", "2.5", FRAMES, RATE)).toEqual({ ok: true, start: 1_000, end: 2_500 });
    expect(trimRange("0:00", "0:03.50", FRAMES, RATE)).toEqual({ ok: true, start: 0, end: 3_500 });
  });

  it("keeps to the end when the end typed is the length shown", () => {
    // 3.456 seconds, shown rounded down as 0:03.45.
    expect(trimRange("0", "0:03.45", 3_456, RATE)).toEqual({ ok: true, start: 0, end: 3_456 });
  });

  it("refuses a range outside the recording, or backwards", () => {
    expect(trimRange("4", "5", FRAMES, RATE)).toEqual({
      ok: false,
      error: "The start is after the recording ends, at 0:03.50.",
    });
    expect(trimRange("3.5", "3.5", FRAMES, RATE)).toMatchObject({ ok: false });
    expect(trimRange("1", "9", FRAMES, RATE)).toEqual({
      ok: false,
      error: "The end is after the recording ends, at 0:03.50.",
    });
    expect(trimRange("2", "1", FRAMES, RATE)).toEqual({
      ok: false,
      error: "The end must be after the start.",
    });
    expect(trimRange("1", "1.0004", FRAMES, RATE)).toEqual({
      ok: false,
      error: "The end must be after the start.",
    });
  });

  it("says which time doesn't read", () => {
    expect(trimRange("soon", "2", FRAMES, RATE)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^The start doesn't read/),
    });
    expect(trimRange("1", "", FRAMES, RATE)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^The end is empty/),
    });
  });
});

describe("trimCommands", () => {
  it("keeps the range with audio-sdk's keepRange", () => {
    expect(trimCommands({ start: 10, end: 20 })).toEqual([
      { type: "audio.keepRange", start: 10, end: 20 },
    ]);
  });
});

describe("trimmedName", () => {
  it("names the new WAV after the recording", () => {
    expect(trimmedName("voice memo.m4a")).toBe("voice memo-trimmed.wav");
  });
});
