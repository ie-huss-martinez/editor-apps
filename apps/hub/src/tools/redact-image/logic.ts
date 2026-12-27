import type { ImageCommand } from "@hussmartinez/image-sdk";
import { imageOutputName, type OutputType } from "../image/files.ts";
import type { Region, Size } from "../image/region.ts";

/**
 * The colour the areas are covered with. A solid fill replaces every pixel
 * beneath it; image-sdk's other mode, pixelate, keeps an average of them,
 * so it isn't offered.
 */
export const COVER_COLOUR = "#000000";

/**
 * The edit that covers each region with solid black in the new image. The
 * SDK draws redactions over everything else, before the image is encoded,
 * so the pixels beneath aren't in the file.
 */
export function redactCommands(regions: readonly Region[]): ImageCommand[] {
  if (regions.length === 0) return [];
  return [
    {
      type: "image.insertRedactions",
      at: 0,
      redactions: regions.map(({ x, y, width, height }, index) => ({
        key: `cover-${index + 1}`,
        mode: "solid",
        colour: COVER_COLOUR,
        x,
        y,
        width,
        height,
      })),
    },
  ];
}

/** A starting area to type over, in the image's top left corner: 100 × 100 pixels, or the image if it's smaller. */
export function startingRegion(image: Size): Region {
  return { x: 0, y: 0, width: Math.min(100, image.width), height: Math.min(100, image.height) };
}

/** Such as `scan-redacted.png`. */
export function redactedName(sourceName: string, type: OutputType): string {
  return imageOutputName(sourceName, "redacted", type);
}
