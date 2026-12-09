import type { PdfBuildPage } from "@hussmartinez/pdf-sdk";
import { byteLength, describePages, NAME_PART_MAX_BYTES, outputName } from "../pdf/pages.ts";

/** The pages to copy, numbered from 1, as pages of the source `source`. */
export function extractPages(source: string, pages: readonly number[]): PdfBuildPage[] {
  return pages.map((page) => ({ source, pageIndex: page - 1 }));
}

/**
 * Such as `report-pages-1-3_7.pdf`. A list too long for a file name keeps
 * the whole ranges that fit and ends with `_etc`, such as
 * `report-pages-1_3_5_etc.pdf`, never a page number cut in two.
 */
export function extractName(sourceName: string, pages: readonly number[]): string {
  const runs = describePages(pages).split(", ");
  const suffix = (kept: readonly string[]) => `pages-${kept.join("_")}`;
  if (byteLength(suffix(runs)) <= NAME_PART_MAX_BYTES) {
    return outputName(sourceName, suffix(runs));
  }
  const kept: string[] = [];
  for (const run of runs) {
    if (byteLength(`${suffix([...kept, run])}_etc`) > NAME_PART_MAX_BYTES) break;
    kept.push(run);
  }
  return outputName(sourceName, `${suffix(kept)}_etc`);
}
