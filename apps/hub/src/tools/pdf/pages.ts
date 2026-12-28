/**
 * What the PDF tools share and can check without a browser: reading a list
 * of pages a person typed, and naming the file a tool makes.
 */

export type PageList =
  | { readonly ok: true; readonly pages: readonly number[] }
  | { readonly ok: false; readonly error: string };

/** Every page from `1` to `pageCount`. */
export function allPages(pageCount: number): number[] {
  return Array.from({ length: pageCount }, (_, index) => index + 1);
}

/**
 * Reads the pages a person typed, such as `1-3, 7, 10-`: page numbers
 * from 1, and ranges, with an open end for "to the last page". Commas,
 * semicolons or spaces separate them. The pages come back once each, in the
 * document's order, or with the reason they can't.
 */
export function parsePageList(text: string, pageCount: number): PageList {
  const parts = text
    .trim()
    // One space for any run first, so the next step is linear: with \s*
    // on both sides of the dash, a long run of spaces is scanned again
    // from each of its positions.
    .replace(/\s+/g, " ")
    // "1 - 3" and "1–3" are ranges too.
    .replace(/ ?[-–] ?/g, "-")
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, error: "Enter the pages, such as 1-3, 7." };
  const pages = new Set<number>();
  for (const part of parts) {
    // The second number only after a dash, so a long run of digits can't
    // be split between two groups in every way before it's refused.
    const match = /^(\d+)?(?:(-)(\d+)?)?$/.exec(part);
    if (!match || (!match[1] && !match[3]) || (!match[2] && !match[1])) {
      return { ok: false, error: `“${part}” isn't a page or a range, such as 3 or 1-5.` };
    }
    const first = match[1] ? Number(match[1]) : 1;
    const last = match[2] ? (match[3] ? Number(match[3]) : pageCount) : first;
    for (const page of [first, last]) {
      if (page < 1 || page > pageCount) {
        return {
          ok: false,
          error: `There's no page ${page}: this PDF has ${pageCountText(pageCount)}.`,
        };
      }
    }
    if (first > last) {
      return { ok: false, error: `“${part}” goes backwards: write it as ${last}-${first}.` };
    }
    for (let page = first; page <= last; page += 1) pages.add(page);
  }
  return { ok: true, pages: [...pages].sort((a, b) => a - b) };
}

/** Pages as a person would write them, such as `1-3, 7`. */
export function describePages(pages: readonly number[]): string {
  const runs: string[] = [];
  let start: number | undefined;
  let previous: number | undefined;
  const close = () => {
    if (start === undefined || previous === undefined) return;
    runs.push(start === previous ? `${start}` : `${start}-${previous}`);
  };
  for (const page of pages) {
    if (previous === undefined || page !== previous + 1) {
      close();
      start = page;
    }
    previous = page;
  }
  close();
  return runs.join(", ");
}

/** The pages a typed list names, or none while it doesn't read as a list. */
export function listedPages(text: string, pageCount: number): ReadonlySet<number> {
  const list = parsePageList(text, pageCount);
  return new Set(list.ok ? list.pages : []);
}

/**
 * The typed list with `page` added if it wasn't in it, or taken out if it
 * was, written as {@link describePages} does. A list that doesn't read is
 * started again from the page.
 */
export function togglePageInList(text: string, pageCount: number, page: number): string {
  const pages = new Set(listedPages(text, pageCount));
  if (!pages.delete(page)) pages.add(page);
  return describePages([...pages].sort((a, b) => a - b));
}

/** How far a page or file is turned clockwise, in degrees. */
export type Turn = 0 | 90 | 180 | 270;

/** `turn` turned by `degrees` more, a multiple of 90, forward or back. */
export function turnBy(turn: Turn, degrees: number): Turn {
  return ((((turn + degrees) % 360) + 360) % 360) as Turn;
}

/** "1 page", "12 pages". */
export function pageCountText(count: number): string {
  return `${count.toLocaleString("en")} ${count === 1 ? "page" : "pages"}`;
}

/**
 * The most bytes a made file's name takes from the source file's name, and
 * from the tool's suffix. With the hyphen and `.pdf`, a name stays within
 * 205 bytes of UTF-8, under the 255-byte limit of common file systems.
 */
export const NAME_PART_MAX_BYTES = 100;

/**
 * Characters a made file's name never holds: control characters, the
 * marks that reorder text, such as an override that shows `exe.pdf` as
 * `fdp.exe`, path separators and the characters file systems reserve.
 */
const UNSAFE_IN_NAMES =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point.
  /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]+/g;

const encoder = new TextEncoder();

/** How many bytes `text` takes in UTF-8. */
export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

/** `text` cut to at most `max` bytes of UTF-8, between whole characters. */
export function fitBytes(text: string, max: number): string {
  let fitted = "";
  let bytes = 0;
  for (const character of text) {
    bytes += byteLength(character);
    if (bytes > max) break;
    fitted += character;
  }
  return fitted;
}

/**
 * The name of a file a tool makes from another, such as `report-rotated.pdf`
 * from `report.pdf`. The name comes from the person's file, so it's cleaned
 * to one short name, with no path or control characters. Each part is cut
 * to {@link NAME_PART_MAX_BYTES}, by bytes, since file systems limit bytes.
 */
export function outputName(sourceName: string, suffix: string): string {
  const base = fitBytes(
    sourceName
      .replace(/\.pdf$/i, "")
      .replace(UNSAFE_IN_NAMES, " ")
      .trim()
      .replace(/^\.+/, ""),
    NAME_PART_MAX_BYTES,
  ).trim();
  return `${base || "document"}-${fitBytes(suffix, NAME_PART_MAX_BYTES)}.pdf`;
}
