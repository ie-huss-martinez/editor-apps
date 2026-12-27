import type { PdfBuildPage, PdfRotation } from "@hussmartinez/pdf-sdk";

export type Turn = "right" | "left" | "half";

/** Each turn, as the clockwise degrees the SDK adds to a page's rotation. */
export const TURN_ANGLES: Readonly<Record<Turn, PdfRotation>> = {
  right: 90,
  left: 270,
  half: 180,
};

/**
 * Every page of the source, in order, with `turn` added to those listed,
 * numbered from 1. Pages not listed keep their rotation.
 */
export function rotatePages(
  source: string,
  pageCount: number,
  pages: readonly number[],
  turn: Turn,
): PdfBuildPage[] {
  const turned = new Set(pages);
  return Array.from({ length: pageCount }, (_, pageIndex) =>
    turned.has(pageIndex + 1)
      ? { source, pageIndex, rotation: TURN_ANGLES[turn] }
      : { source, pageIndex },
  );
}
