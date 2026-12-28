import type { PdfBuildPage } from "@hussmartinez/pdf-sdk";
import type { Turn } from "../pdf/pages.ts";

/**
 * Every page of the source, in order, each turned by its own entry of
 * `turns` more than it already is, or left as it is for `0` or no entry.
 */
export function rotatePages(
  source: string,
  turns: readonly Turn[],
  pageCount: number,
): PdfBuildPage[] {
  return Array.from({ length: pageCount }, (_, pageIndex) => {
    const rotation = turns[pageIndex] ?? 0;
    return rotation === 0 ? { source, pageIndex } : { source, pageIndex, rotation };
  });
}

/** How many of the turns turn a page. */
export function turnedCount(turns: readonly Turn[]): number {
  return turns.filter((turn) => turn !== 0).length;
}
