import type { PdfBuildPage } from "@hussmartinez/pdf-sdk";
import { describePages, outputName } from "../pdf/pages.ts";

/** The pages to copy, numbered from 1, as pages of the source `source`. */
export function extractPages(source: string, pages: readonly number[]): PdfBuildPage[] {
  return pages.map((page) => ({ source, pageIndex: page - 1 }));
}

/** Such as `report-pages-1-3_7.pdf`. */
export function extractName(sourceName: string, pages: readonly number[]): string {
  return outputName(sourceName, `pages-${describePages(pages).replaceAll(", ", "_")}`);
}
