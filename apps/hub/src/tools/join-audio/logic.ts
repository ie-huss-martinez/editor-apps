/**
 * What Join Audio works out without a browser. The order is the person's:
 * the list is reordered, and its selection kept, as Merge PDF's list is.
 */

export { moveItem, selectionAfterRemoval } from "../merge-pdf/logic.ts";

/** The joined file's name. The sources' names stay out of it: there are several. */
export const JOINED_NAME = "joined.wav";

/** The fewest recordings worth joining. */
export const MIN_TO_JOIN = 2;

/** How long the recordings are together, in seconds, as their probes expect. */
export function totalSeconds(recordings: readonly { readonly seconds: number }[]): number {
  return recordings.reduce((total, { seconds }) => total + seconds, 0);
}
