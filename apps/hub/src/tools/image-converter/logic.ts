import type { ImageExportFormat } from "@hussmartinez/image-sdk";
import { imageOutputName, type OutputType } from "../image/files.ts";

/** The formats offered, in order. */
export const CONVERT_TYPES = [
  { value: "jpeg", label: "JPEG" },
  { value: "png", label: "PNG" },
  { value: "webp", label: "WebP" },
] as const satisfies readonly { value: OutputType; label: string }[];

/** The quality the tool starts at, from 1 to 100: well compressed, with little visible loss. */
export const DEFAULT_QUALITY = 80;

/** Whether a format is lossy, so that its quality applies. */
export function hasQuality(type: OutputType): boolean {
  return type !== "png";
}

/**
 * The SDK's format for a type, with the quality, from 1 to 100, for the
 * lossy ones. Quality outside that range is kept inside it.
 */
export function convertFormat(type: OutputType, quality: number): ImageExportFormat {
  if (type === "png") return { type };
  const kept = Math.min(
    100,
    Math.max(1, Math.round(Number.isFinite(quality) ? quality : DEFAULT_QUALITY)),
  );
  return { type, quality: kept / 100 };
}

/** Such as `photo-converted.webp`. */
export function convertedName(sourceName: string, type: OutputType): string {
  return imageOutputName(sourceName, "converted", type);
}
