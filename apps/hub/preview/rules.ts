/**
 * Reads Cloudflare's `_headers` file, as the build writes it, so the
 * preview serves each path with the headers production gives it. Only what
 * the build writes is supported: path rules with `*` splats, each followed
 * by indented `Name: value` lines.
 */

export interface HeaderRule {
  /** The path the rule applies to, such as `/*` or `/_astro/*`. */
  readonly pattern: string;
  readonly headers: readonly (readonly [name: string, value: string])[];
}

/**
 * The rules in a `_headers` file, in order.
 *
 * @throws `SyntaxError` for a header line before any rule, or a line that
 *   isn't a rule, a header or a comment.
 */
export function parseHeaders(text: string): HeaderRule[] {
  const rules: { pattern: string; headers: [string, string][] }[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === "" || line.trimStart().startsWith("#")) return;
    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), headers: [] });
      return;
    }
    const header = /^\s+([A-Za-z0-9-]+):\s*(.*)$/.exec(line);
    const rule = rules.at(-1);
    if (!header || !rule) {
      throw new SyntaxError(`_headers line ${index + 1} isn't a rule or a header: ${line}`);
    }
    rule.headers.push([header[1] as string, (header[2] as string).trim()]);
  });
  return rules;
}

/**
 * Whether a rule's path, with `*` matching anything, covers a request's
 * path. Anything includes a line break, which a decoded path such as
 * `/a%0Ab` holds: without the `s` flag, it would escape `/*`.
 */
export function matches(pattern: string, pathname: string): boolean {
  const source = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}$`, "s").test(pathname);
}

/**
 * The headers for a path: those of every rule that covers it, in the file's
 * order. A header that two rules set is joined with a comma, as Cloudflare
 * does.
 */
export function headersFor(rules: readonly HeaderRule[], pathname: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const rule of rules) {
    if (!matches(rule.pattern, pathname)) continue;
    for (const [name, value] of rule.headers) {
      const key = name.toLowerCase();
      headers[key] = headers[key] === undefined ? value : `${headers[key]}, ${value}`;
    }
  }
  return headers;
}
