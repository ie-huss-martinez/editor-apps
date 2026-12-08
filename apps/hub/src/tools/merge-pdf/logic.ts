import type { PdfBuildPage } from "@hussmartinez/pdf-sdk";

/** A file to merge: its id in the build, and how many pages it has. */
export interface MergeSource {
  readonly id: string;
  readonly pageCount: number;
}

/** Every page of each file, one file after another, in the order given. */
export function mergePages(sources: readonly MergeSource[]): PdfBuildPage[] {
  return sources.flatMap(({ id, pageCount }) =>
    Array.from({ length: pageCount }, (_, pageIndex) => ({ source: id, pageIndex })),
  );
}

/** Moves the item at `from` so that it ends up at `to`. */
export function moveItem<Item>(items: readonly Item[], from: number, to: number): Item[] {
  if (from < 0 || from >= items.length) return [...items];
  const moved = [...items];
  const [item] = moved.splice(from, 1) as [Item];
  moved.splice(Math.max(0, Math.min(to, moved.length)), 0, item);
  return moved;
}

/** The merged file's name. The sources' names stay out of it: there are several. */
export const MERGED_NAME = "merged.pdf";
