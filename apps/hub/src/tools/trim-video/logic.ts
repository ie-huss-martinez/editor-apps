import type { DeleteRangeCommand, VideoExportContainer } from "@hussmartinez/video-sdk";
import { parseTime } from "../audio/time.ts";
import { videoOutputName } from "../video/files.ts";

/** The part of a video to keep, in output frames: from `start`, up to but not including `end`. */
export type TrimRange =
  | { readonly ok: true; readonly start: number; readonly end: number }
  | { readonly ok: false; readonly error: string };

/**
 * A time as the trim fields show it: minutes, seconds and thousandths, as
 * `1:05.250`, with hours from an hour on. Thousandths are rounded down, so
 * a length shown is never longer than the video, and at the SDK's highest
 * frame rate, 120 a second, typing it back lands on the same frame.
 */
export function preciseTime(seconds: number): string {
  const thousandths = Math.floor(Math.max(0, seconds) * 1000 + 1e-6);
  const fraction = String(thousandths % 1000).padStart(3, "0");
  const whole = Math.floor(thousandths / 1000);
  const s = String(whole % 60).padStart(2, "0");
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}.${fraction}` : `${m}:${s}.${fraction}`;
}

/**
 * Reads the start and end a person typed, as seconds or `m:ss`, against a
 * video `frames` long at `framesPerSecond`. A time past the video's end is
 * refused as it is, with no allowance; one within it lands on the nearest
 * whole frame, as every edit in video-sdk does, and the part kept must be
 * at least one frame.
 */
export function trimRange(
  startText: string,
  endText: string,
  frames: number,
  framesPerSecond: number,
): TrimRange {
  const start = parseTime(startText, "The start");
  if (!start.ok) return start;
  const end = parseTime(endText, "The end");
  if (!end.ok) return end;
  const duration = frames / framesPerSecond;
  const length = preciseTime(duration);
  if (start.seconds >= duration) {
    return { ok: false, error: `The start is at or after the video's end, at ${length}.` };
  }
  if (end.seconds > duration) {
    return { ok: false, error: `The end is after the video's end, at ${length}.` };
  }
  const startFrame = Math.round(start.seconds * framesPerSecond);
  const endFrame = Math.min(frames, Math.round(end.seconds * framesPerSecond));
  if (endFrame <= startFrame) {
    return { ok: false, error: "The end must be after the start, by at least one frame." };
  }
  return { ok: true, start: startFrame, end: endFrame };
}

/**
 * The edits that keep the range of a video of one clip `frames` long, as
 * video-sdk takes them: the frames after it are deleted, then those
 * before it. Each deleted range reaches an end of the clip, so neither
 * splits it, and neither needs a key for a new part.
 */
export function trimCommands(
  range: { readonly start: number; readonly end: number },
  frames: number,
): DeleteRangeCommand[] {
  const commands: DeleteRangeCommand[] = [];
  if (range.end < frames) {
    commands.push({ type: "video.deleteRange", start: range.end, end: frames, keys: [] });
  }
  if (range.start > 0) {
    commands.push({ type: "video.deleteRange", start: 0, end: range.start, keys: [] });
  }
  return commands;
}

/** `holiday-trimmed.mp4` from `holiday.mov`. */
export function trimmedName(sourceName: string, container: VideoExportContainer): string {
  return videoOutputName(sourceName, "trimmed", container);
}
