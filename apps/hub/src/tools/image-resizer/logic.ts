import type { ImageCommand, ImageOutput } from "@hussmartinez/image-sdk";
import { imageOutputName, type OutputType } from "../image/files.ts";
import type { Size } from "../image/region.ts";

/**
 * How a person gives the new size. The image always keeps its proportions,
 * and is never made larger: image-sdk's output is the image scaled down, or
 * fitted inside a box, and has no way to stretch or enlarge it.
 */
export type ResizeBy = "width" | "height" | "box" | "percent";

export interface ResizeRequest {
  readonly by: ResizeBy;
  /** In pixels, for `width` and `box`. */
  readonly width: number;
  /** In pixels, for `height` and `box`. */
  readonly height: number;
  /** From 1 to 100, for `percent`. */
  readonly percent: number;
}

export type Resize =
  | { readonly ok: true; readonly output: ImageOutput; readonly size: Size }
  | { readonly ok: false; readonly error: string };

const whole = (value: number) => Number.isInteger(value) && value >= 1;

/**
 * The size the image is exported at, as SDK's output, and the size that
 * makes, or why it can't be made. The size is worked out as the SDK's
 * `outputSize` works it out, which a unit test checks.
 */
export function resizeOutput(request: ResizeRequest, image: Size): Resize {
  const { by } = request;
  const n = (value: number) => value.toLocaleString("en");
  if (by === "percent") {
    if (!Number.isFinite(request.percent) || request.percent <= 0 || request.percent > 100) {
      return { ok: false, error: "Enter a percentage from 1 to 100." };
    }
    const scale = request.percent / 100;
    return { ok: true, output: { kind: "scale", scale }, size: scaled(image, scale) };
  }
  const width = by === "height" ? image.width : request.width;
  const height = by === "width" ? image.height : request.height;
  if (!whole(width) || !whole(height)) {
    return { ok: false, error: "Enter a size in whole pixels, of at least 1." };
  }
  if (by === "width" && width > image.width) {
    return {
      ok: false,
      error: `This image is ${n(image.width)} pixels wide, and this tool doesn't make images larger.`,
    };
  }
  if (by === "height" && height > image.height) {
    return {
      ok: false,
      error: `This image is ${n(image.height)} pixels high, and this tool doesn't make images larger.`,
    };
  }
  const scale = Math.min(1, width / image.width, height / image.height);
  return { ok: true, output: { kind: "fit", width, height }, size: scaled(image, scale) };
}

function scaled(image: Size, scale: number): Size {
  return {
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
  };
}

/** The edit that sets the export's size. */
export function resizeCommands(output: ImageOutput): ImageCommand[] {
  return [{ type: "image.setOutput", output }];
}

/** Such as `photo-800x600.jpg`. */
export function resizedName(sourceName: string, size: Size, type: OutputType): string {
  return imageOutputName(sourceName, `${size.width}x${size.height}`, type);
}
