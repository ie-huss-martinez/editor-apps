import type { AudioKeepRangeCommand } from "@hussmartinez/audio-sdk";
import { audioOutputName } from "../audio/files.ts";
import { endFrame, formatTime, parseTime, toFrames } from "../audio/time.ts";

/** The part of a recording to keep, in frames: from `start`, up to but not including `end`. */
export type TrimRange =
  | { readonly ok: true; readonly start: number; readonly end: number }
  | { readonly ok: false; readonly error: string };

/**
 * Reads the start and end a person typed, as seconds or `m:ss`, against a
 * recording `frames` long at `sampleRate`.
 */
export function trimRange(
  startText: string,
  endText: string,
  frames: number,
  sampleRate: number,
): TrimRange {
  const start = parseTime(startText, "The start");
  if (!start.ok) return start;
  const endTime = parseTime(endText, "The end");
  if (!endTime.ok) return endTime;
  const length = formatTime(frames / sampleRate);
  // The start is never moved: a start just before the end keeps those last
  // frames, even in a recording shorter than a hundredth of a second.
  const startFrame = toFrames(start.seconds, sampleRate);
  if (startFrame >= frames) {
    return { ok: false, error: `The start is at or after the recording's end, at ${length}.` };
  }
  const end = endFrame(endTime.seconds, frames, sampleRate);
  if (end === undefined) {
    return { ok: false, error: `The end is after the recording ends, at ${length}.` };
  }
  if (end <= startFrame) {
    return { ok: false, error: "The end must be after the start." };
  }
  return { ok: true, start: startFrame, end };
}

/** The edit that keeps the range, as audio-sdk takes it. */
export function trimCommands(range: {
  readonly start: number;
  readonly end: number;
}): AudioKeepRangeCommand[] {
  return [{ type: "audio.keepRange", start: range.start, end: range.end }];
}

/** `interview-trimmed.wav` from `interview.mp3`. */
export function trimmedName(sourceName: string): string {
  return audioOutputName(sourceName, "trimmed");
}
