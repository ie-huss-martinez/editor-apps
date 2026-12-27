import type { APIRoute } from "astro";
import { appConfig } from "../app.config.ts";
import { TOOLS, toolPath } from "../catalog/tools.ts";

/** Text for XML, with its five special characters escaped. */
function xml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character] ??
      character,
  );
}

/** Every page worth finding: the home page and each tool's, at the site's address. */
export const GET: APIRoute = () => {
  const pages = ["/", ...TOOLS.map(({ slug }) => toolPath(slug))];
  const urls = pages.map(
    (page) => `  <url><loc>${xml(new URL(page, appConfig.url).href)}</loc></url>`,
  );
  return new Response(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      "</urlset>",
      "",
    ].join("\n"),
    { headers: { "Content-Type": "application/xml" } },
  );
};
