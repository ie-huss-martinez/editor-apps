/**
 * What the audio tools share and can check without a browser: the files
 * they open, the WAV files they write, and their names.
 */

import type { AudioCodec, AudioSampleFormat } from "@hussmartinez/audio-sdk";
import { baseName } from "../names.ts";

/**
 * What the drop zones accept: the formats audio-sdk reads. WAV and AIFF
 * open in every browser, in the SDK's own worker; the rest decode with the
 * browser's own decoder, so which open depends on the browser.
 */
export const ACCEPTED_TYPES = [
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/aiff",
  "audio/x-aiff",
  "audio/flac",
  "audio/x-flac",
  "audio/mpeg",
  "audio/mp3",
  "audio/aac",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
  "audio/opus",
  "audio/webm",
  "video/webm",
  ".wav",
  ".aif",
  ".aiff",
  ".aifc",
  ".flac",
  ".mp3",
  ".aac",
  ".m4a",
  ".mp4",
  ".ogg",
  ".oga",
  ".opus",
  ".webm",
  ".mka",
].join(",");

/** Each codec's name, as a person reads it. */
export const CODEC_NAMES: Readonly<Record<AudioCodec, string>> = {
  pcm: "uncompressed audio",
  mp3: "MP3",
  aac: "AAC",
  alac: "Apple Lossless",
  opus: "Opus",
  vorbis: "Vorbis",
  flac: "FLAC",
};

/**
 * The ways a WAV file can hold its samples, which audio-sdk writes. WAV is
 * the only container it writes, so every tool's file is a WAV.
 */
export const SAMPLE_FORMATS = [
  { value: "pcm16", label: "16-bit" },
  { value: "pcm24", label: "24-bit" },
  { value: "float32", label: "32-bit float" },
] as const satisfies readonly { value: AudioSampleFormat; label: string }[];

/** "16-bit WAV". */
export function wavText(format: AudioSampleFormat): string {
  return `${SAMPLE_FORMATS.find(({ value }) => value === format)?.label ?? format} WAV`;
}

/** "mono", "stereo" or "6 channels". */
export function channelsText(channels: number): string {
  if (channels === 1) return "mono";
  if (channels === 2) return "stereo";
  return `${channels.toLocaleString("en")} channels`;
}

/**
 * The name of a WAV a tool makes, such as `interview-trimmed.wav` from
 * `interview.mp3`: the person's name without its extension, cleaned, then
 * the suffix.
 */
export function audioOutputName(sourceName: string, suffix: string): string {
  return `${baseName(sourceName, /\.[a-z0-9]{1,5}$/i, "audio")}-${suffix}.wav`;
}
