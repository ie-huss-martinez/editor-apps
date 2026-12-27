import type { Engine } from "@editor-apps/build-config/playwright";

/**
 * What the site declares about itself. With `wrangler.jsonc`, it's the only
 * place its domain, and the editors' addresses, appear (docs/adr/0001).
 */
export const appConfig = {
  /** The site's public address, for canonical links and the sitemap. */
  url: "https://forfreedom.app/",
  /**
   * The browsers the site supports and is tested in. The first is the one
   * pull requests test in.
   */
  engines: ["chromium", "firefox", "webkit"] satisfies Engine[],
  /** The site's name, the home page's one `<h1>`, and the line under it. */
  title: "Forfreedom",
  tagline: "Free tools that run in your browser. Files never leave this device.",
  /** The editors, each on its own subdomain, in the order they're offered. */
  editors: [
    {
      url: "https://pdf.forfreedom.app/",
      name: "PDF Editor",
      line: "Rotate, reorder, insert and remove pages.",
    },
    {
      url: "https://image.forfreedom.app/",
      name: "Image Editor",
      line: "Crop, rotate, adjust, redact and annotate.",
    },
    {
      url: "https://audio.forfreedom.app/",
      name: "Audio Editor",
      line: "Trim, split, fade and mix recordings.",
    },
    {
      url: "https://video.forfreedom.app/",
      name: "Video Editor",
      line: "Cut, join and export clips.",
    },
    {
      url: "https://notes.forfreedom.app/",
      name: "Notes",
      line: "Handwritten notebooks, and notes on PDFs.",
    },
  ],
} as const;
