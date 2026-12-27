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
  { id: "images", name: "Images" },
  { id: "audio", name: "Audio" },
  { id: "video", name: "Video" },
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
    slug: "image-converter",
    name: "Image Converter",
    line: "Convert and compress images to JPEG, PNG or WebP.",
    about:
      "Saves a copy in the format you choose, at the quality you choose for JPEG and WebP. The copy leaves out where and when the photo was taken, and the camera's details.",
    category: "images",
    keywords: ["compress", "jpg", "png", "webp", "heic", "change format", "remove exif", "image"],
  },
  {
    slug: "image-resizer",
    name: "Image Resizer",
    line: "Make an image smaller, by width, height or percentage.",
    about:
      "Scales an image down to the width or height you give, to fit inside a box, or by a percentage, keeping its proportions. The original file isn't changed.",
    category: "images",
    keywords: ["resize", "scale", "shrink", "smaller", "dimensions", "pixels", "photo"],
  },
  {
    slug: "crop-image",
    name: "Crop Image",
    line: "Cut an image down to the area you mark.",
    about:
      "Drag across the picture, or type the area in pixels, and save just that part as a new image, in the original's format.",
    category: "images",
    keywords: ["trim", "cut", "crop photo", "select area", "picture"],
  },
  {
    slug: "redact-image",
    name: "Redact Image",
    line: "Black out parts of an image so they can't be recovered.",
    about:
      "Covers the areas you mark with solid black in a new image. The pixels beneath are replaced, not hidden under a layer, so nothing in the new file brings them back.",
    category: "images",
    keywords: ["black out", "censor", "hide", "anonymise", "privacy", "screenshot"],
  },
  {
    slug: "trim-audio",
    name: "Trim Audio",
    line: "Cut a recording down to the part between two times.",
    about:
      "Type where the part you want starts and ends, in seconds or minutes and seconds, and save just that part as a WAV file. The recording is read on this device, and never uploaded.",
    category: "audio",
    keywords: ["cut", "crop", "clip", "shorten", "mp3", "wav", "sound", "music", "ringtone"],
  },
  {
    slug: "join-audio",
    name: "Join Audio",
    line: "Combine several recordings into one, in the order you choose.",
    about:
      "Puts each recording straight after the one before it, in one WAV file. Recordings at another sample rate are converted to the first one's, and a mono one joins a stereo one in both channels.",
    category: "audio",
    keywords: ["merge", "combine", "concatenate", "append", "mp3", "wav", "sound", "music"],
  },
  {
    slug: "fade-audio",
    name: "Fade Audio",
    line: "Fade a recording in from silence and out to silence.",
    about:
      "Sets how long the sound takes to rise from silence at the start and to fall to silence at the end, evenly, and saves the result as a WAV file. The middle is left as it is.",
    category: "audio",
    keywords: ["fade in", "fade out", "volume", "smooth", "mp3", "wav", "sound", "music"],
  },
  {
    slug: "trim-video",
    name: "Trim Video",
    line: "Cut a video down to the part between two times.",
    about:
      "Type where the part you want starts and ends, in seconds or minutes and seconds, and save just that part as an MP4 or WebM file. The video is read and encoded again on this device, and never uploaded.",
    category: "video",
    keywords: ["cut", "crop", "clip", "shorten", "mp4", "mov", "webm", "movie", "film"],
  },
  {
    slug: "join-video",
    name: "Join Video",
    line: "Combine several videos into one, in the order you choose.",
    about:
      "Puts each video straight after the one before it, in one MP4 or WebM file, at the first one's size and frame rate. A video of another shape is fitted inside, with black bars.",
    category: "video",
    keywords: ["merge", "combine", "concatenate", "append", "mp4", "mov", "webm", "movie", "clips"],
  },
  {
    slug: "rotate-video",
    name: "Rotate Video",
    line: "Turn a video a quarter or half turn, such as one filmed sideways.",
    about:
      "Turns the picture 90° either way or 180°, and saves the result as a new MP4 or WebM file, with its width and height swapped for a quarter turn so nothing is cut or boxed in.",
    category: "video",
    keywords: ["turn", "flip", "sideways", "portrait", "landscape", "orientation", "mp4", "mov"],
  },
  {
    slug: "mute-video",
    name: "Mute Video",
    line: "Remove the sound from a video.",
    about:
      "Saves a copy of the video with no sound track at all, as an MP4 or WebM file. The picture is kept, encoded again on this device.",
    category: "video",
    keywords: ["remove audio", "silent", "no sound", "strip audio", "mp4", "mov", "webm"],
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
