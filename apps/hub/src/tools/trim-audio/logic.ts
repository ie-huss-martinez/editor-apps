import type { AudioKeepRangeCommand } from "@hussmartinez/audio-sdk";
import { audioOutputName } from "../audio/files.ts";
import { formatTime, frameWithin, parseTime } from "../audio/time.ts";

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
  const end = parseTime(endText, "The end");
  if (!end.ok) return end;
  const length = formatTime(frames / sampleRate);
  const startFrame = frameWithin(start.seconds, frames, sampleRate);
  const endFrame = frameWithin(end.seconds, frames, sampleRate);
  if (startFrame === undefined || startFrame >= frames) {
    return { ok: false, error: `The start is after the recording ends, at ${length}.` };
  }
  if (endFrame === undefined) {
    return { ok: false, error: `The end is after the recording ends, at ${length}.` };
  }
  if (endFrame <= startFrame) {
    return { ok: false, error: "The end must be after the start." };
  }
  return { ok: true, start: startFrame, end: endFrame };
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
