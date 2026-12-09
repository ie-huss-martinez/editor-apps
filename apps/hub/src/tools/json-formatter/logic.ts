export type Indent = "2" | "4" | "tab" | "min";

export type Result =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: string };

/** The whitespace JSON allows between tokens. */
const SPACE = new Set([" ", "\t", "\n", "\r"]);

/** What ends a number or a literal such as `true`. */
const END_OF_VALUE = new Set([",", "]", "}", ...SPACE]);

/**
 * Lays JSON out with the indent asked for, or says why the text isn't JSON.
 *
 * `JSON.parse` only checks the text. The layout is made from the text's own
 * tokens, never from the parsed value, so nothing in the data changes: a
 * number keeps every digit, such as 9007199254740993 or 1e400, which a
 * JavaScript number would round or turn into null; a string keeps its
 * escapes; and a repeated key stays.
 */
export function formatJson(text: string, indent: Indent): Result {
  if (text.trim() === "") return { ok: true, text: "" };
  try {
    JSON.parse(text);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "This isn't valid JSON." };
  }
  const unit = indent === "tab" ? "\t" : indent === "min" ? "" : " ".repeat(Number(indent));
  return { ok: true, text: layOut(text, unit) };
}

/** Valid JSON, laid out again with `unit` per level, or on one line for none. */
function layOut(json: string, unit: string): string {
  const line = (depth: number) => (unit === "" ? "" : `\n${unit.repeat(depth)}`);
  let out = "";
  let depth = 0;
  let index = 0;
  while (index < json.length) {
    const character = json[index] as string;
    if (SPACE.has(character)) {
      index += 1;
    } else if (character === '"') {
      // A string, as written, escapes included.
      let end = index + 1;
      while (json[end] !== '"') end += json[end] === "\\" ? 2 : 1;
      out += json.slice(index, end + 1);
      index = end + 1;
    } else if (character === "{" || character === "[") {
      let next = index + 1;
      while (SPACE.has(json[next] as string)) next += 1;
      if (json[next] === (character === "{" ? "}" : "]")) {
        // An empty object or array stays on its line, as JSON.stringify writes it.
        out += `${character}${json[next]}`;
        index = next + 1;
      } else {
        depth += 1;
        out += character + line(depth);
        index += 1;
      }
    } else if (character === "}" || character === "]") {
      depth -= 1;
      out += line(depth) + character;
      index += 1;
    } else if (character === ",") {
      out += `,${line(depth)}`;
      index += 1;
    } else if (character === ":") {
      out += unit === "" ? ":" : ": ";
      index += 1;
    } else {
      // A number or a literal, as written.
      let end = index;
      while (end < json.length && !END_OF_VALUE.has(json[end] as string)) end += 1;
      out += json.slice(index, end);
      index = end;
    }
  }
  return out;
}
