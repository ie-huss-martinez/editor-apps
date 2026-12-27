import type { APIRoute } from "astro";
import { appConfig } from "../app.config.ts";

/** Every page may be crawled, and the sitemap lists them. */
export const GET: APIRoute = () =>
  new Response(
    [
      "User-agent: *",
      "Allow: /",
      "",
      `Sitemap: ${new URL("sitemap.xml", appConfig.url).href}`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
