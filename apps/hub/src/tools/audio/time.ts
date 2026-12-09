/**
 * Times as people type and read them: seconds, or minutes and seconds, such
 * as `90`, `1:30` or `1:30.5`. The audio tools take every time from the
 * keyboard, so these are the only way a time gets in.
 */

/** A time a person typed, read, or why it doesn't read. */
export type ParsedTime =
  | { readonly ok: true; readonly seconds: number }
  | { readonly ok: false; readonly error: string };

/** `90`, `90.5`, `1:30`, `1:30.25` or `1:02:03.5`: the last part may have a fraction. */
const TIME = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d*)?|\.\d+)$/;

/**
 * Reads a time typed as seconds, `m:ss` or `h:mm:ss`, each with an optional
 * fraction of a second, such as `1:30.5`. Spaces around it are ignored. A
 * comma reads as a decimal point, as many people type it.
 *
 * @param label - What the time is, such as "The start", for the error.
 */
export function parseTime(text: string, label: string): ParsedTime {
  const typed = text.trim().replace(",", ".");
  if (typed === "") return { ok: false, error: `${label} is empty. Type a time, such as 1:30.` };
  const match = TIME.exec(typed);
  if (!match) {
    return {
      ok: false,
      error: `${label} doesn't read as a time. Type seconds, such as 90, or minutes and seconds, such as 1:30.`,
    };
  }
  const [, first, second, last] = match;
  const hours = second === undefined ? 0 : Number(first);
  const minutes = second === undefined ? Number(first ?? 0) : Number(second);
  const seconds = Number(last);
  // After a colon, minutes and seconds are under 60, as on a clock.
  if ((first !== undefined && seconds >= 60) || (second !== undefined && minutes >= 60)) {
    return {
      ok: false,
      error: `${label} has more than 59 in a minutes or seconds place. Use 1:30 for 90 seconds.`,
    };
  }
  const total = hours * 3600 + minutes * 60 + seconds;
  // Hundreds of digits read as Infinity.
  if (!Number.isFinite(total)) {
    return { ok: false, error: `${label} is too long a time.` };
  }
  return { ok: true, seconds: total };
}

/** Whole hundredths of a second in a time, rounded down, as the tools show it. */
function hundredths(seconds: number): number {
  return Math.floor(Math.max(0, seconds) * 100 + 1e-6);
}

/**
 * A time as the tools show it: minutes, seconds and hundredths, as
 * `1:05.25`, with hours from an hour on, as `1:02:05.00`. Hundredths are
 * rounded down, so a length shown is never longer than the audio, and
 * typing it back never asks for more than there is.
 */
export function formatTime(seconds: number): string {
  const shown = hundredths(seconds);
  const fraction = String(shown % 100).padStart(2, "0");
  const whole = Math.floor(shown / 100);
  const s = String(whole % 60).padStart(2, "0");
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}.${fraction}` : `${m}:${s}.${fraction}`;
}

/** A length in words, for the status line: "2.5 seconds", "1 minute 30 seconds". */
export function durationText(seconds: number): string {
  const shown = hundredths(seconds);
  const minutes = Math.floor(shown / 6000);
  const rest = (shown - minutes * 6000) / 100;
  const restText = `${rest.toLocaleString("en", { maximumFractionDigits: 2 })} ${rest === 1 ? "second" : "seconds"}`;
  if (minutes === 0) return restText;
  const minutesText = `${minutes.toLocaleString("en")} ${minutes === 1 ? "minute" : "minutes"}`;
  return rest === 0 ? minutesText : `${minutesText} ${restText}`;
}

/** The nearest whole frame to a time, at a sample rate: every position in the SDK is in frames. */
export function toFrames(seconds: number, sampleRate: number): number {
  return Math.round(seconds * sampleRate);
}

/**
 * The frame a typed end stands for in a recording `frames` long, or
 * `undefined` past its end. The tools show a length rounded down to
 * hundredths, so that length typed back, as it's prefilled, is the whole
 * recording, to its last frame. Any other time is the nearest frame, so an
 * end a few milliseconds short trims them, and one past the end is refused.
 */
export function endFrame(seconds: number, frames: number, sampleRate: number): number | undefined {
  const shown = hundredths(frames / sampleRate) / 100;
  if (Math.abs(seconds - shown) < 1e-9) return frames;
  const frame = toFrames(seconds, sampleRate);
  return frame > frames ? undefined : frame;
}
