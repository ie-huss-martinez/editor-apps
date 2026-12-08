/**
 * The catalogue: every tool the site offers (docs/adr/0013). One entry here
 * gives a tool its page at `/tools/<slug>/`, its card on the home page, its
 * place in the search, and its line in the sitemap. Its component is
 * `src/tools/<slug>/Tool.tsx`, added in the same change: a unit test fails
 * on an entry without a component, or a component without an entry.
 *
 * No React and no browser API here: the build reads this file too, to
 * write each tool's page.
 */

/** The groups the home page lists the tools under, in order. */
export const CATEGORIES = [
  { id: "pdf", name: "PDF" },
  { id: "developer", name: "Developer" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export interface Tool {
  /** The tool's address, `/tools/<slug>/`: lowercase words joined by hyphens. Never change one that's live. */
  readonly slug: string;
  /** The tool's name: its page's one `<h1>` and its card's title. */
  readonly name: string;
  /** One line on what it does, for its card, its page and its description in search results. */
  readonly line: string;
  /** A sentence or two more, shown under the tool. */
  readonly about: string;
  readonly category: CategoryId;
  /** Other words a person might search for. */
  readonly keywords: readonly string[];
}

export const TOOLS = [
  {
    slug: "merge-pdf",
    name: "Merge PDF",
    line: "Combine several PDFs into one, in the order you choose.",
    about:
      "Adds every page of each PDF, one file after another, into a new PDF. The files are read and joined on this device, and never uploaded.",
    category: "pdf",
    keywords: ["combine", "join", "append", "concatenate", "pdf"],
  },
  {
    slug: "split-pdf",
    name: "Split PDF",
    line: "Extract a range of pages into a new PDF.",
    about:
      "Copies the pages you list, such as 1-3, 7, into a new PDF, in the document's order. The original file isn't changed.",
    category: "pdf",
    keywords: ["extract pages", "page range", "separate", "cut", "pdf"],
  },
  {
    slug: "rotate-pdf",
    name: "Rotate PDF",
    line: "Turn every page of a PDF, or only some, a quarter or half turn.",
    about:
      "Rotates pages clockwise, anticlockwise or upside down, adding to any rotation they already have, and saves the result as a new PDF.",
    category: "pdf",
    keywords: ["turn", "landscape", "portrait", "orientation", "pdf"],
  },
  {
    slug: "delete-pdf-pages",
    name: "Delete PDF Pages",
    line: "Remove pages from a PDF.",
    about:
      "Saves a new PDF without the pages you list, such as 2, 5-6. The other pages keep their order, and the original file isn't changed.",
    category: "pdf",
    keywords: ["remove pages", "drop pages", "trim", "page range", "pdf"],
  },
  {
    slug: "json-formatter",
    name: "JSON Formatter",
    line: "Format, validate and minify JSON.",
    about:
      "Paste JSON to check that it's valid and lay it out with two spaces, four spaces or tabs, or to minify it onto one line. An error says where the text stops being JSON.",
    category: "developer",
    keywords: ["pretty print", "beautify", "validate", "minify", "lint"],
  },
] as const satisfies readonly Tool[];

/** Where a tool's page is. */
export function toolPath(slug: string): string {
  return `/tools/${slug}/`;
}

/** The tools of one category, in the catalogue's order. */
export function toolsIn(category: CategoryId): Tool[] {
  return TOOLS.filter((tool) => tool.category === category);
}

/** The words a tool is found by: its name, line, category and keywords, in lowercase. */
export function searchText(tool: Tool): string {
  return [tool.name, tool.line, tool.category, ...tool.keywords].join(" ").toLowerCase();
}

/**
 * Whether text, such as a tool's {@link searchText}, matches what a person
 * typed: every word typed must be in it. Anything matches nothing typed.
 * The home page's search runs it in the browser, over each card's words.
 */
export function matchesQuery(text: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = text.toLowerCase();
  return words.every((word) => haystack.includes(word));
}
