import type { PdfBuildPage } from "@hussmartinez/pdf-sdk";
import type { Turn } from "../pdf/pages.ts";

/** A file to merge: its id in the build, how many pages it has, and how far it's turned. */
export interface MergeSource {
  readonly id: string;
  readonly pageCount: number;
  readonly turn?: Turn;
}

/**
 * Every page of each file, one file after another, in the order given. A
 * turned file's pages each turn more than they already are.
 */
export function mergePages(sources: readonly MergeSource[]): PdfBuildPage[] {
  return sources.flatMap(({ id, pageCount, turn = 0 }) =>
    Array.from({ length: pageCount }, (_, pageIndex) =>
      turn === 0 ? { source: id, pageIndex } : { source: id, pageIndex, rotation: turn },
    ),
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

/**
 * What's selected once the item `removed` is gone from `items`: the same
 * item if it's another, or else the one that took the removed one's place,
 * or the one before it if it was last, or nothing once the list is empty.
 * (The audio and video join tools list their files this way too.)
 */
export function selectionAfterRemoval(
  items: readonly { readonly id: string }[],
  removed: string,
  selected: string | null,
): string | null {
  const index = items.findIndex(({ id }) => id === removed);
  if (selected !== removed && items.some(({ id }) => id === selected)) return selected;
  if (index < 0) return selected;
  return items[index + 1]?.id ?? items[index - 1]?.id ?? null;
}
