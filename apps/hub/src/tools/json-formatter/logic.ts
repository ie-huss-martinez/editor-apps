export type Indent = "2" | "4" | "tab" | "min";

export type Result =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: string };

/** Lays JSON out with the indent asked for, or says why the text isn't JSON. */
export function formatJson(text: string, indent: Indent): Result {
  if (text.trim() === "") return { ok: true, text: "" };
  try {
    const value: unknown = JSON.parse(text);
    const space = indent === "tab" ? "\t" : indent === "min" ? undefined : Number(indent);
    return { ok: true, text: JSON.stringify(value, null, space) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "This isn't valid JSON." };
  }
}
