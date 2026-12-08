import type { ImageCommand } from "@hussmartinez/image-sdk";
import { imageOutputName, type OutputType } from "../image/files.ts";
import { isWholeImage, type Region, type Size } from "../image/region.ts";

/** The edit that crops the image to the region: none for the whole image. */
export function cropCommands(region: Region, image: Size): ImageCommand[] {
  if (isWholeImage(region, image)) return [];
  return [{ type: "image.setCrop", crop: { ...region } }];
}

/** Such as `photo-cropped.jpg`. */
export function croppedName(sourceName: string, type: OutputType): string {
  return imageOutputName(sourceName, "cropped", type);
}
