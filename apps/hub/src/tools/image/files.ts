/**
 * What the image tools share and can check without a browser: the formats
 * they write, the names of the files they make, and how sizes read.
 */

import type { ImageFormat } from "@hussmartinez/image-sdk";
import { baseName } from "../names.ts";

/** The formats the tools write: those every browser's canvas encodes, and WebP where it can. */
export type OutputType = "jpeg" | "png" | "webp";

/** Each format's name, as a person reads it. */
export const FORMAT_NAMES: Readonly<Record<ImageFormat, string>> = {
  jpeg: "JPEG",
  png: "PNG",
  webp: "WebP",
  gif: "GIF",
  avif: "AVIF",
  heif: "HEIF",
  bmp: "BMP",
};

const EXTENSIONS: Readonly<Record<OutputType, string>> = { jpeg: "jpg", png: "png", webp: "webp" };

/** What the drop zones accept: the formats image-sdk opens. */
export const ACCEPTED_TYPES =
  "image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,image/bmp,.jpg,.jpeg,.png,.webp,.gif,.avif,.heic,.heif,.bmp";

/**
 * The format a tool that doesn't convert writes: the image's own, when it's
 * one the tools write, and otherwise PNG, which loses nothing.
 */
export function keptType(format: ImageFormat): OutputType {
  return format === "jpeg" || format === "webp" ? format : "png";
}

/**
 * The name of an image a tool makes, such as `photo-cropped.jpg` from
 * `photo.jpeg`: the person's name without its extension, cleaned, then the
 * suffix and the new format's extension.
 */
export function imageOutputName(sourceName: string, suffix: string, type: OutputType): string {
  return `${baseName(sourceName, /\.[a-z0-9]{1,5}$/i, "image")}-${suffix}.${EXTENSIONS[type]}`;
}

/** "1,200 × 800 pixels". */
export function sizeText(width: number, height: number): string {
  return `${width.toLocaleString("en")} × ${height.toLocaleString("en")} pixels`;
}

/** "820 bytes", "245 KB", "1.2 MB", in units of 1,000. */
export function bytesText(bytes: number): string {
  if (bytes < 1000) return `${bytes.toLocaleString("en")} ${bytes === 1 ? "byte" : "bytes"}`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000).toLocaleString("en")} KB`;
  return `${(bytes / 1_000_000).toLocaleString("en", { maximumFractionDigits: 1 })} MB`;
}

/** How a new file's size compares with the original's: "62% smaller than the original". */
export function changeText(before: number, after: number): string {
  const percent = before > 0 ? Math.round((Math.abs(after - before) / before) * 100) : 0;
  if (percent === 0) return "about the same size as the original";
  return `${percent.toLocaleString("en")}% ${after < before ? "smaller" : "larger"} than the original`;
}

/** Which kinds of metadata a file carries, as image-sdk's probe reports them. */
export interface MetadataPresence {
  readonly location: boolean;
  readonly camera: boolean;
  readonly timestamps: boolean;
  readonly thumbnail: boolean;
  readonly other: boolean;
}

/**
 * What a file records about itself that the new image leaves out, as a
 * sentence, or `undefined` when it records none of it.
 */
export function metadataText(metadata: MetadataPresence): string | undefined {
  const kinds = [
    metadata.location && "where it was taken",
    metadata.camera && "the camera's details",
    metadata.timestamps && "when it was taken",
    metadata.thumbnail && "a thumbnail",
    metadata.other && "other details",
  ].filter((kind): kind is string => typeof kind === "string");
  if (kinds.length === 0) return undefined;
  const list =
    kinds.length === 1
      ? kinds[0]
      : `${kinds.slice(0, -1).join(", ")}${kinds.length > 2 ? "," : ""} and ${kinds.at(-1)}`;
  return `This file records ${list}. The new image leaves all of that out.`;
}
