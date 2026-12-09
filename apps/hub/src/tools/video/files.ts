/**
 * What the video tools share and can check without a browser: the files
 * they open, the files they write, their names, and what the page says
 * they support. Nothing here imports video-sdk's code, so a tool's page
 * loads none of it until a file is chosen; `files.test.ts` checks the
 * limits said here against the SDK's own.
 */

import type { VideoExportContainer, VideoExportQuality } from "@hussmartinez/video-sdk";
import { baseName } from "../names.ts";

/**
 * What the drop zones accept: the containers video-sdk opens, which it
 * recognises by their bytes, never by their name. Which codecs open in
 * them depends on the browser.
 */
export const ACCEPTED_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska",
  ".mp4",
  ".m4v",
  ".mov",
  ".webm",
  ".mkv",
  ".dav",
].join(",");

/**
 * The SDK's default limits, as the page says them. The SDK applies its
 * own, and `files.test.ts` fails if these ever stop matching them.
 */
export const LIMITS = {
  fileSize: { bytes: 4_000_000_000, text: "4 GB" },
  duration: { milliseconds: 3 * 60 * 60 * 1000, text: "3 hours" },
  framePixels: { pixels: 3840 * 2160, text: "3840 × 2160 pixels" },
  frameRate: { perSecond: 120, text: "120 frames a second" },
  files: { count: 20, text: "20" },
} as const;

/**
 * The shortest video the tools open, in microseconds, as the SDK counts
 * time. video-sdk 0.11.1 measures a file's frame rate as the most frames
 * in any one second of it, so a file shorter than a second reads as a
 * lower rate than it has, which its export would then be made at, with
 * frames dropped. Until the SDK measures short files another way, the
 * tools refuse them rather than make that file.
 */
export const MIN_DURATION = 1_000_000;

/** Whether a video, by its length in microseconds, is too short for the tools to measure. */
export function tooShort(duration: number): boolean {
  return duration < MIN_DURATION;
}

/** What the tools say of a video too short for them. */
export const TOO_SHORT_TEXT =
  "This video is shorter than one second. These tools can't yet tell the frame rate of so short a video, so they don't open it.";

/**
 * The container to ask the SDK for. Asked for MP4 by name, the SDK writes
 * MP4 or fails; asked for nothing, it writes MP4 where the browser can
 * encode it and WebM otherwise. So MP4 is asked for as nothing, and the
 * page shows the container the browser wrote when it differs.
 */
export function exportContainer(container: VideoExportContainer): VideoExportContainer | undefined {
  return container === "mp4" ? undefined : container;
}

/** The containers a tool saves, as the person chooses them. */
export const CONTAINERS = [
  { value: "mp4", label: "MP4" },
  { value: "webm", label: "WebM" },
] as const satisfies readonly { value: VideoExportContainer; label: string }[];

/** How much an export spends on quality, which sets its size. */
export const QUALITIES = [
  { value: "low", label: "Smaller file" },
  { value: "medium", label: "Balanced" },
  { value: "high", label: "Higher quality" },
] as const satisfies readonly { value: VideoExportQuality; label: string }[];

/** What a tool saves: the container asked for, and how much it spends on quality. */
export interface ExportSettings {
  readonly container: VideoExportContainer;
  readonly quality: VideoExportQuality;
}

export const DEFAULT_SETTINGS: ExportSettings = { container: "mp4", quality: "medium" };

/** "MP4" or "WebM". */
export function containerText(container: VideoExportContainer): string {
  return CONTAINERS.find(({ value }) => value === container)?.label ?? container;
}

/**
 * A codec's name as a person reads it, from its WebCodecs codec string,
 * such as `avc1.64001f`, or `undefined` for one the page doesn't name.
 */
export function codecName(codec: string): string | undefined {
  const family = codec.toLowerCase().split(".")[0] ?? "";
  const names: Readonly<Record<string, string>> = {
    avc1: "H.264",
    avc3: "H.264",
    hvc1: "HEVC",
    hev1: "HEVC",
    vp8: "VP8",
    vp09: "VP9",
    vp9: "VP9",
    av01: "AV1",
    mp4a: "AAC",
    opus: "Opus",
    vorbis: "Vorbis",
    flac: "FLAC",
    alaw: "G.711",
    ulaw: "G.711",
  };
  return names[family];
}

/** "320 × 180". */
export function sizeText(width: number, height: number): string {
  return `${width.toLocaleString("en")} × ${height.toLocaleString("en")}`;
}

/** "30" or "29.97": frames a second, to at most two places. */
export function frameRateText(framesPerSecond: number): string {
  return framesPerSecond.toLocaleString("en", { maximumFractionDigits: 2 });
}

/** "820 KB" or "12.4 MB": a file's size, in decimal units, as the SDK's limits are. */
export function fileSizeText(bytes: number): string {
  const units = ["bytes", "KB", "MB", "GB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toLocaleString("en", { maximumFractionDigits: digits })} ${units[unit]}`;
}

/**
 * The name of a file a tool makes, such as `holiday-trimmed.mp4` from
 * `holiday.mov`: the person's name without its extension, cleaned, then
 * the suffix and the container the browser wrote.
 */
export function videoOutputName(
  sourceName: string,
  suffix: string,
  container: VideoExportContainer,
): string {
  return `${baseName(sourceName, /\.[a-z0-9]{1,5}$/i, "video")}-${suffix}.${container}`;
}
