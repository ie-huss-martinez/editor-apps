import type { AudioSetFadeCommand } from "@hussmartinez/audio-sdk";
import { audioOutputName } from "../audio/files.ts";
import { formatTime, parseTime, toFrames } from "../audio/time.ts";

/** How long each fade is, in frames. */
export type Fades =
  | { readonly ok: true; readonly fadeIn: number; readonly fadeOut: number }
  | { readonly ok: false; readonly error: string };

/**
 * Reads the fade lengths a person typed, as seconds or `m:ss`, against a
 * recording `frames` long at `sampleRate`. A fade of 0 is none, but one of
 * the two must be longer. Together they must fit in the recording, as
 * audio-sdk requires.
 */
export function fadeLengths(
  inText: string,
  outText: string,
  frames: number,
  sampleRate: number,
): Fades {
  const fadeIn = parseTime(inText, "The fade in");
  if (!fadeIn.ok) return fadeIn;
  const fadeOut = parseTime(outText, "The fade out");
  if (!fadeOut.ok) return fadeOut;
  const inFrames = toFrames(fadeIn.seconds, sampleRate);
  const outFrames = toFrames(fadeOut.seconds, sampleRate);
  if (inFrames === 0 && outFrames === 0) {
    return { ok: false, error: "Both fades are 0. Give the fade in or the fade out a length." };
  }
  if (inFrames + outFrames > frames) {
    return {
      ok: false,
      error: `The fades together are longer than the recording, which is ${formatTime(frames / sampleRate)}.`,
    };
  }
  return { ok: true, fadeIn: inFrames, fadeOut: outFrames };
}

/**
 * The edits that set both fades on the recording's one clip, as audio-sdk
 * takes them. A linear fade changes the volume at an even rate: it starts
 * from silence on the first frame, and reaches silence on the last.
 */
export function fadeCommands(
  clipKey: string,
  fades: { readonly fadeIn: number; readonly fadeOut: number },
): AudioSetFadeCommand[] {
  return [
    { type: "audio.setFade", key: clipKey, edge: "in", frames: fades.fadeIn, curve: "linear" },
    { type: "audio.setFade", key: clipKey, edge: "out", frames: fades.fadeOut, curve: "linear" },
  ];
}

/** `song-faded.wav` from `song.mp3`. */
export function fadedName(sourceName: string): string {
  return audioOutputName(sourceName, "faded");
}
