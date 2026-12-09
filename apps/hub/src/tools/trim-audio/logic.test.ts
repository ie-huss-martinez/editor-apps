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
    expect(trimRange("0", "3.45", 3_456, RATE)).toEqual({ ok: true, start: 0, end: 3_456 });
  });

  it("opens a recording shorter than a hundredth of a second with its own times", () => {
    // 5 ms at 44,100 Hz, shown as 0:00.00: the prefilled start and end keep all of it.
    expect(trimRange("0:00", "0:00.00", 220, 44_100)).toEqual({ ok: true, start: 0, end: 220 });
  });

  it("keeps a start a few milliseconds before the end where it is", () => {
    // 2 seconds: 1.995 to the end keeps the last 5 ms.
    expect(trimRange("1.995", "0:02.00", 2_000, RATE)).toEqual({
      ok: true,
      start: 1_995,
      end: 2_000,
    });
  });

  it("trims an end 5 ms short, and refuses one 5 ms past the end", () => {
    expect(trimRange("0", "1.995", 2_000, RATE)).toEqual({ ok: true, start: 0, end: 1_995 });
    expect(trimRange("0", "2.005", 2_000, RATE)).toEqual({
      ok: false,
      error: "The end is after the recording ends, at 0:02.00.",
    });
  });

  it("refuses a range outside the recording, or backwards", () => {
    expect(trimRange("4", "5", FRAMES, RATE)).toEqual({
      ok: false,
      error: "The start is at or after the recording's end, at 0:03.50.",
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
