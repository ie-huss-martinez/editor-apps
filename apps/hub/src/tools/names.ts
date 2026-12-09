/**
 * The name of a file a tool makes from a person's file. The name comes from
 * their file, so it's untrusted: it's cleaned to one short name, with no
 * path, no control or bidirectional characters, and no leading dots.
 */

/**
 * Characters a made file's name never holds: control characters, the
 * marks that reorder text, such as an override that shows `exe.png` as
 * `gnp.exe`, path separators and the characters file systems reserve.
 */
const UNSAFE_IN_NAMES =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point.
  /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]+/g;

/**
 * The most bytes of UTF-8 a made file's name takes from the person's: with
 * a tool's short suffix and an extension, well under the 255-byte limit of
 * common file systems.
 */
export const BASE_NAME_MAX_BYTES = 100;

const encoder = new TextEncoder();

/** `text` cut to at most `max` bytes of UTF-8, between whole characters. */
function fitBytes(text: string, max: number): string {
  let fitted = "";
  let bytes = 0;
  for (const character of text) {
    bytes += encoder.encode(character).length;
    if (bytes > max) break;
    fitted += character;
  }
  return fitted;
}

/**
 * The cleaned name of `sourceName` without its extension, such as `photo`
 * from `photo.jpeg`, or `fallback` when nothing's left.
 *
 * @param extension - What to take off the end, such as `/\.png$/i`.
 */
export function baseName(sourceName: string, extension: RegExp, fallback: string): string {
  const cleaned = sourceName
    .replace(extension, "")
    .replace(UNSAFE_IN_NAMES, " ")
    // Spaces and dots together, so a dot left after a separator, as in
    // `/../.hidden`, goes too.
    .replace(/^[\s.]+/, "")
    .trimEnd();
  return fitBytes(cleaned, BASE_NAME_MAX_BYTES).trim() || fallback;
}
