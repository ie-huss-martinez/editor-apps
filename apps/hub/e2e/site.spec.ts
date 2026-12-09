import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import {
  expect,
  expectPolicyOrigins,
  expectSecurityHeaders,
  expectThirdPartyLicenses,
  type Problems,
  test,
} from "@editor-apps/build-config/playwright";
import type { Page } from "@playwright/test";
import { appConfig } from "../src/app.config.ts";
import { TOOLS, toolPath } from "../src/catalog/tools.ts";

// The site around the tools: its headers, its pages' HTML, the search,
// the layout's accessibility, and what each page loads. The `problems`
// fixture fails a test on a console error, a policy violation, a failed
// response or a request to another origin.

const TOOL_PAGES = TOOLS.map(({ slug }) => toolPath(slug));

/** The editors' cards and the tools', as the home page lists them. */
const CARD_COUNT = TOOLS.length + appConfig.editors.length;

/**
 * Takes an expected 404 for `path` out of the problems the fixture checks:
 * the response, and the console's line about it, which Chromium and WebKit
 * log and Firefox doesn't.
 */
function expectedNotFound(problems: Problems, path: string): void {
  const response = problems.errors.findIndex(
    (error) => error.startsWith("404 ") && error.endsWith(path),
  );
  expect(response, `the 404 for ${path}`).toBeGreaterThanOrEqual(0);
  problems.errors.splice(response, 1);
  const logged = problems.errors.findIndex((error) =>
    /^console: Failed to load resource: .*404/.test(error),
  );
  if (logged >= 0) problems.errors.splice(logged, 1);
}

for (const path of ["/", toolPath("merge-pdf"), toolPath("trim-audio"), toolPath("trim-video")]) {
  test(`${path} is served with the strict policy and opens no other origin`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    const headers = response?.headers() ?? {};
    expectSecurityHeaders(headers);
    // Script and style from the site's own files only: no inline code, no hashes.
    const policy = headers["content-security-policy"] ?? "";
    expect(policy).toMatch(/(^|; )script-src 'self'( 'wasm-unsafe-eval')?(;|$)/);
    expect(policy).toMatch(/(^|; )style-src 'self'(;|$)/);
    expectPolicyOrigins(headers, "script-src", []);
    expectPolicyOrigins(headers, "connect-src", []);
    // No blob: or data: images: the image tools draw their previews on a canvas.
    expectPolicyOrigins(headers, "img-src", []);
    // No media at all: the audio and video tools play nothing, so default-src 'none' holds.
    expect(policy).not.toContain("media-src");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}

test("every page's HTML has its own title, description, canonical link and heading, and no inline code", async ({
  page,
}) => {
  const seen = { titles: new Set<string>(), descriptions: new Set<string>() };
  const pages = [
    { path: "/", h1: appConfig.title },
    ...TOOLS.map((tool) => ({ path: toolPath(tool.slug), h1: tool.name })),
  ];
  for (const { path, h1 } of pages) {
    // The HTML as served, before any script runs.
    const html = await (await page.request.get(path)).text();
    const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
    const description = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
    expect(title, `${path}'s title`).toBeTruthy();
    expect(description, `${path}'s description`).toBeTruthy();
    seen.titles.add(title ?? "");
    seen.descriptions.add(description ?? "");
    expect(html, `${path}'s canonical link`).toContain(
      `<link rel="canonical" href="${new URL(path, appConfig.url).href}">`,
    );
    expect([...html.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((match) => match[1])).toEqual([h1]);
    // Every script has a src, and there's no <style> element or style attribute.
    expect(html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? [], `${path}'s inline scripts`).toEqual(
      [],
    );
    expect(html.match(/<style[\s>]/g) ?? [], `${path}'s inline styles`).toEqual([]);
    expect(html.match(/\sstyle=/g) ?? [], `${path}'s style attributes`).toEqual([]);
  }
  expect(seen.titles.size, "titles of their own").toBe(pages.length);
  expect(seen.descriptions.size, "descriptions of their own").toBe(pages.length);
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the home page lists every tool and editor, with no search box", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-search]")).toHaveCount(CARD_COUNT);
    for (const tool of TOOLS) {
      await expect(page.getByRole("link", { name: new RegExp(`^${tool.name}\\b`) })).toBeVisible();
    }
    await expect(page.getByRole("searchbox")).toHaveCount(0);
  });

  test("a tool's page says it needs JavaScript", async ({ page }) => {
    await page.goto(toolPath("merge-pdf"));
    // Chromium doesn't render <noscript> when a test turns scripts off, so
    // the message is checked in the page, not on screen.
    await expect(page.locator("noscript")).toHaveCount(1);
    expect(await page.locator("noscript").textContent()).toContain("needs JavaScript");
  });
});

test("the home page's search filters the cards as you type, and says how many match", async ({
  page,
}) => {
  await page.goto("/");
  const cards = page.locator("[data-search]:visible");
  const status = page.getByRole("status");
  await expect(cards).toHaveCount(CARD_COUNT);

  // Reached by keyboard: the skip link, the site's name, then the search box.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const search = page.getByRole("searchbox", { name: "Search the tools" });
  await expect(search).toBeFocused();

  // Three tools combine files; another word narrows them to one.
  await page.keyboard.type("combine");
  await expect(cards).toHaveCount(3);
  await expect(page.getByRole("link", { name: /^Join Audio\b/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Join Video\b/ })).toBeVisible();
  await expect(status).toHaveText("3 tools match.");
  await page.keyboard.type(" pdf");
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^Merge PDF\b/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Developer" })).toBeHidden();
  await expect(status).toHaveText("1 tool matches.");

  await search.fill("pdf split");
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^Split PDF\b/ })).toBeVisible();

  await search.fill("zzz");
  await expect(cards).toHaveCount(0);
  await expect(status).toHaveText("No tool matches “zzz”.");

  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(cards).toHaveCount(CARD_COUNT);
  await expect(status).toHaveText("");
});

test("a tool whose code can't load says so, with what to do", async ({ page, problems }) => {
  await page.route(/\/_astro\/tool-json-formatter\.[\w-]+\.js$/, (route) => route.abort());
  await page.goto(toolPath("json-formatter"));
  await expect(page.getByRole("alert")).toHaveText(
    "This tool couldn't load. Check the connection, then reload the page.",
  );
  await expect(page.locator("#app-tool-root")).not.toHaveAttribute("data-hydrated", "");
  // The blocked request, and any console line about it, are this test's doing.
  const expected = (error: string) => /tool-json-formatter|Failed to load|ERR_FAILED/.test(error);
  expect(problems.errors.some(expected)).toBe(true);
  problems.errors.splice(0, problems.errors.length, ...problems.errors.filter((e) => !expected(e)));
});

test("each page has its landmarks, a skip link to its content, and the footer's promise", async ({
  page,
}) => {
  for (const path of ["/", toolPath("split-pdf")]) {
    await page.goto(path);
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toContainText(
      "No accounts, no ads, no tracking. Files never leave your device",
    );

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  }
});

test("each tool's page links back to the list", async ({ page }) => {
  for (const path of TOOL_PAGES) {
    await page.goto(path);
    const back = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link");
    await expect(back).toHaveText("All tools");
    await expect(back).toHaveAttribute("href", "/");
  }
});

test("the pages reflow at 320 pixels wide, with no sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/", ...TOOL_PAGES]) {
    await page.goto(path);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, path).toBeLessThanOrEqual(320);
  }
});

test("the pages follow the system's light or dark setting", async ({ page }) => {
  const look = async (scheme: "light" | "dark") => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(toolPath("json-formatter"));
    return page.evaluate(() => {
      const header = document.querySelector("header");
      return {
        body: getComputedStyle(document.body).backgroundColor,
        header: header ? getComputedStyle(header).backgroundColor : "",
        text: getComputedStyle(document.body).color,
      };
    });
  };
  const light = await look("light");
  const dark = await look("dark");
  expect(light.body).not.toBe(dark.body);
  expect(light.header).not.toBe(dark.header);
  expect(light.text).not.toBe(dark.text);
});

test("an unknown address gets the site's 404 page, kept out of search results", async ({
  page,
  problems,
}) => {
  const response = await page.goto("/no-such-page/");
  expect(response?.status()).toBe(404);
  expectSecurityHeaders(response?.headers() ?? {});
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  await expect(page.getByRole("banner")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  expectedNotFound(problems, "/no-such-page/");
});

/** The installed pdf-sdk's version, and one of the files it self-hosts, from the hub's folder. */
function pdfSdkAsset(): { version: string; file: string } {
  const manifest = createRequire(path.join(process.cwd(), "package.json")).resolve(
    "@hussmartinez/pdf-sdk/package.json",
  );
  const { version } = createRequire(manifest)("./package.json") as { version: string };
  const assets = path.join(path.dirname(manifest), "dist", "assets");
  const found = readdirSync(assets, { withFileTypes: true, recursive: true }).find((entry) =>
    entry.isFile(),
  );
  const file = found && path.relative(assets, path.join(found.parentPath, found.name));
  if (!file) throw new Error("pdf-sdk ships no assets to serve.");
  return { version, file };
}

test("hashed files and the SDK's versioned files are cached for good, and pages aren't", async ({
  page,
}) => {
  const immutable = /^public, max-age=31536000, immutable$/;
  const home = await page.goto("/");
  expect(home?.headers()["cache-control"] ?? "").not.toContain("immutable");

  const astro = await page
    .locator('script[src^="/_astro/"], link[rel="stylesheet"][href^="/_astro/"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("src") ?? element.getAttribute("href") ?? ""),
    );
  expect(astro.length, "the page's files under /_astro/").toBeGreaterThan(0);
  for (const url of astro) {
    const response = await page.request.get(url);
    expect(response.status(), url).toBe(200);
    expect(response.headers()["cache-control"], url).toMatch(immutable);
  }

  const { version, file } = pdfSdkAsset();
  const sdk = await page.request.get(`/pdf-sdk/${version}/${file.split(path.sep).join("/")}`);
  expect(sdk.status(), file).toBe(200);
  expect(sdk.headers()["cache-control"], file).toMatch(immutable);
});

test("odd addresses get no file they shouldn't, and every answer keeps the policy", async ({
  page,
  baseURL,
}) => {
  // Absolute, so a path that starts with // isn't read as another host.
  const at = (pathname: string) => `${new URL(baseURL ?? "").origin}${pathname}`;
  // Cloudflare's configuration is read, never served.
  for (const pathname of ["/_headers", "//_headers"]) {
    expect((await page.request.get(at(pathname))).status(), pathname).toBe(404);
  }
  // A redirect stays on this site, whatever slashes the path starts with.
  const twice = await page.request.get(at("//tools/merge-pdf"), { maxRedirects: 0 });
  if (twice.status() >= 300 && twice.status() < 400) {
    expect(twice.headers().location ?? "").toMatch(/^\/(?!\/)/);
  }
  // A line break in the path doesn't escape the site-wide headers.
  for (const pathname of ["/%0a", "/tools/%0d%0a"]) {
    expectSecurityHeaders((await page.request.get(at(pathname))).headers());
  }
});

test("the sitemap lists the home page and every tool, and robots.txt points to it", async ({
  page,
}) => {
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(listed).toEqual(["/", ...TOOL_PAGES].map((path) => new URL(path, appConfig.url).href));

  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).toContain(`Sitemap: ${new URL("sitemap.xml", appConfig.url).href}`);

  await expectThirdPartyLicenses(page, "@hussmartinez/pdf-sdk");
  await expectThirdPartyLicenses(page, "@hussmartinez/image-sdk");
  await expectThirdPartyLicenses(page, "@hussmartinez/audio-sdk");
  await expectThirdPartyLicenses(page, "@hussmartinez/video-sdk");
});

/** The site's own scripts a page loaded, by file name without its hash. */
async function scriptsLoaded(page: Page, path: string, problems: Problems): Promise<string[]> {
  const before = problems.requests.length;
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  return problems.requests
    .slice(before)
    .map((url) => new URL(url).pathname)
    .filter((pathname) => pathname.endsWith(".js"))
    .map((pathname) => (pathname.split("/").pop() ?? "").replace(/\.[\w-]+\.js$/, ""));
}

test("a page loads only its own code", async ({ page, problems }) => {
  // The home page: its search, and no tool, React or SDK.
  const home = await scriptsLoaded(page, "/", problems);
  expect(home.filter((name) => /^tool-|react|sdk/.test(name))).toEqual([]);

  for (const { slug, category } of TOOLS) {
    await page.goto("about:blank");
    const loaded = await scriptsLoaded(page, toolPath(slug), problems);
    await expect(page.locator("#app-tool-root")).toHaveAttribute("data-hydrated", "");
    expect(
      loaded.filter((name) => name.startsWith("tool-")),
      slug,
    ).toEqual([`tool-${slug}`]);
    // The SDKs load only once a file is chosen: pdf-sdk's core is the PDF
    // tools' `sdk` chunk, image-sdk's the image tools' `engine`, and
    // audio-sdk's and video-sdk's their tools' `sdk`.
    expect(
      loaded.filter((name) => name === "sdk" || name === "engine"),
      `${slug} (${category})`,
    ).toEqual([]);
  }
  expect(problems.requests.filter((url) => /\/(pdf|image|audio|video)-sdk\//.test(url))).toEqual(
    [],
  );
});
