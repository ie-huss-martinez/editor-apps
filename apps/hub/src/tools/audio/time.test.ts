import { describe, expect, it } from "vitest";
import { durationText, endFrame, formatTime, parseTime, toFrames } from "./time.ts";

const seconds = (text: string) => {
  const parsed = parseTime(text, "The start");
  return parsed.ok ? parsed.seconds : parsed.error;
};

describe("parseTime", () => {
  it("reads seconds, minutes and seconds, and hours, minutes and seconds", () => {
    expect(seconds("90")).toBe(90);
    expect(seconds("90.5")).toBe(90.5);
    expect(seconds(".5")).toBe(0.5);
    expect(seconds("1:30")).toBe(90);
    expect(seconds("1:30.25")).toBe(90.25);
    expect(seconds("0:05")).toBe(5);
    expect(seconds("1:02:03.5")).toBe(3723.5);
    expect(seconds("  2:00  ")).toBe(120);
  });

  it("reads a comma as a decimal point", () => {
    expect(seconds("1,5")).toBe(1.5);
    expect(seconds("0:01,25")).toBe(1.25);
  });

  it("says what's wrong with a time that doesn't read, naming the field", () => {
    expect(seconds("")).toBe("The start is empty. Type a time, such as 1:30.");
    for (const typed of ["-1", "1:", ":30", "1:2:3:4", "abc", "1.2.3", "1e3", "Infinity"]) {
      expect(seconds(typed), typed).toMatch(/^The start doesn't read as a time\./);
    }
  });

  it("refuses a time too long to be a number", () => {
    expect(seconds("9".repeat(400))).toBe("The start is too long a time.");
  });

  it("refuses 60 or more in a place after a colon, as a clock does", () => {
    expect(seconds("1:60")).toMatch(/^The start has more than 59/);
    expect(seconds("1:75:00")).toMatch(/^The start has more than 59/);
    expect(seconds("1:59.99")).toBeCloseTo(119.99, 9);
  });
});

describe("formatTime", () => {
  it("shows minutes, seconds and hundredths, and hours from an hour on", () => {
    expect(formatTime(0)).toBe("0:00.00");
    expect(formatTime(5.25)).toBe("0:05.25");
    expect(formatTime(90.5)).toBe("1:30.50");
    expect(formatTime(3723.5)).toBe("1:02:03.50");
  });

  it("rounds down, so a length shown is never longer than the audio", () => {
    expect(formatTime(2.999)).toBe("0:02.99");
    expect(formatTime(1.1)).toBe("0:01.10");
  });

  it("reads back as the time it shows", () => {
    for (const value of [0, 1.1, 59.99, 61.05, 3599.99, 7200.01]) {
      const shown = formatTime(value);
      const parsed = parseTime(shown, "The end");
      expect(parsed.ok && formatTime(parsed.seconds), shown).toBe(shown);
    }
  });
});

describe("durationText", () => {
  it("says a length in words", () => {
    expect(durationText(1)).toBe("1 second");
    expect(durationText(2.5)).toBe("2.5 seconds");
    expect(durationText(60)).toBe("1 minute");
    expect(durationText(90.25)).toBe("1 minute 30.25 seconds");
    expect(durationText(150)).toBe("2 minutes 30 seconds");
  });
});

describe("frames", () => {
  it("are the nearest whole frame to a time", () => {
    expect(toFrames(1.5, 44_100)).toBe(66_150);
    expect(toFrames(0.00001, 48_000)).toBe(0);
  });

  it("take the length as shown, typed back, as the end, and any other time as it is", () => {
    // 2.345 seconds at 1,000 Hz, shown as 0:02.34.
    expect(endFrame(2.34, 2_345, 1_000)).toBe(2_345);
    expect(endFrame(2.339, 2_345, 1_000)).toBe(2_339);
    expect(endFrame(2.345, 2_345, 1_000)).toBe(2_345);
    expect(endFrame(2.346, 2_345, 1_000)).toBeUndefined();
    expect(endFrame(0, 2_345, 1_000)).toBe(0);
    // Shorter than a hundredth, shown as 0:00.00.
    expect(endFrame(0, 5, 1_000)).toBe(5);
  });
});
