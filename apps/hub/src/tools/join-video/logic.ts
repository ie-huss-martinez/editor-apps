import type { VideoExportContainer } from "@hussmartinez/video-sdk";

/**
 * What Join Video works out without a browser. The order is the person's:
 * the list is reordered with `moveItem`, which Merge PDF's list uses too.
 */

export { moveItem } from "../merge-pdf/logic.ts";

/** The joined file's name. The sources' names stay out of it: there are several. */
export function joinedName(container: VideoExportContainer): string {
  return `joined.${container}`;
}

/** The fewest videos worth joining. */
export const MIN_TO_JOIN = 2;

/** How long the videos are together, in seconds, as their probes found. */
export function totalSeconds(videos: readonly { readonly seconds: number }[]): number {
  return videos.reduce((total, { seconds }) => total + seconds, 0);
}

/**
 * What's selected once the item `removed` is gone from `items`: the same
 * item if it's another, or else the one that took the removed one's place,
 * or the one before it if it was last, or nothing once the list is empty.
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

/**
 * What the videos differ in that joining changes, as text, or `undefined`
 * when they match: each is fitted inside the first one's picture, with
 * bars where its shape differs.
 */
export function shapeNote(
  videos: readonly { readonly width: number; readonly height: number }[],
): string | undefined {
  const [first, ...rest] = videos;
  if (!first || rest.every(({ width, height }) => width * first.height === height * first.width)) {
    return undefined;
  }
  return `The videos aren't all the same shape. Each is fitted inside the first one's ${first.width.toLocaleString("en")} × ${first.height.toLocaleString("en")} picture, with black bars where its shape differs.`;
}
