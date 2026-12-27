import type { PdfBuildPage } from "@hussmartinez/pdf-sdk";

export type KeptPages =
  | { readonly ok: true; readonly pages: readonly PdfBuildPage[] }
  | { readonly ok: false; readonly error: string };

/**
 * The pages of the source left once those listed, numbered from 1, are
 * gone, in their order. A PDF keeps at least one page.
 */
export function keepPages(
  source: string,
  pageCount: number,
  deleted: readonly number[],
): KeptPages {
  const gone = new Set(deleted);
  const pages: PdfBuildPage[] = [];
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    if (!gone.has(pageIndex + 1)) pages.push({ source, pageIndex });
  }
  if (pages.length === 0) {
    return { ok: false, error: "That's every page. A PDF needs at least one: keep one or more." };
  }
  return { ok: true, pages };
}
