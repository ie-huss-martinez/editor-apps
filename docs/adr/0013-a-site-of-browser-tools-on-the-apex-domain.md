# 0013. A site of browser tools on the apex domain, built with Astro

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

The editors each live on a subdomain ([ADR 0001](0001-one-repository-and-its-layout.md)). The apex domain serves nothing, so a person who types the bare address finds no list of what's there.

Huss decided on 2026-12-09 that the apex grows into a site of many small tools that run in the browser, each with a page of its own that search engines can index, beside the editors. A first draft of `apps/hub`, one static page of links with no build step, was cancelled in favour of that.

The tools take documents, photos and passwords, so "files never leave the device" is the point of the site, and the editors' Content Security Policy is what enforces it: `script-src 'self'; style-src 'self'`, with no inline script or style and no other origin. Whatever builds the site must produce pages that work under that policy as it stands.

## Decision

### One app, `apps/hub`, on its own Worker

- **The site is `apps/hub`,** a workspace app like the editors, deployed by Workers Builds to its own Worker, `forfreedom-home`, with the apex as its custom domain in `wrangler.jsonc` ([docs/deploy.md](../deploy.md)). The domain appears only there and in `src/app.config.ts`.
- **Static output only.** The Worker serves the build's files, with no code of its own. An unknown address gets the site's `404.html`, with a 404 status.
- **The editors stay on their subdomains** and are linked from the home page. Whether they move onto the apex is Huss's decision, still open.

### Astro, with React for the tools

The site is built with Astro's static output, and the tools are React components on ui's.

- **Not Next.js:** its App Router puts inline scripts in every page, for hydration and routing data, which the policy forbids. A static export keeps them.
- **Not plain Vite:** it builds one HTML entry well, but each tool needs its own HTML page, with its own title, description, canonical link and rendered tool, before any script runs. Vite would need a hand-written static renderer for that, which is what Astro is.
- **Astro and its React integration are pinned exactly in the hub,** the only package that uses them, as an app pins its SDK. Dependabot moves them.

### One page per tool, from the catalogue

- **`src/catalog/tools.ts` is the catalogue:** a tool's slug, name, one line, a few more sentences, a category and search keywords. One entry gives the tool its page at `/tools/<slug>/`, its card on the home page, its place in the search and its line in `sitemap.xml`.
- **A tool is its entry and its component, `src/tools/<slug>/Tool.tsx`,** added in the same pull request. A unit test fails on an entry without a component or a component without an entry, so the catalogue never lists a tool that isn't there.
- **Every page's HTML has its own `<title>`, description, canonical link and one `<h1>`,** and the tool itself, rendered at build time. A browser test checks each page's HTML as served.
- **A slug never changes once it's live.** Addresses end with a slash, as Astro writes them.
- **`robots.txt` and `sitemap.xml` are built from the catalogue** and the site's address in `app.config.ts`.

### Tools rendered at build time, hydrated by a script file

Three ways to start a tool in the browser were built and tested in Chrome on 2026-12-09, with Astro 7.4, under the policy above:

| Variant                                                                  | Under `script-src 'self'; style-src 'self'`                                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| An Astro island, `client:load`                                           | Blocked: 2 inline scripts and 1 inline style per page, and the tool never starts                                               |
| Astro's own hash-based policy                                            | Works only once the hashes it computes are copied into the response header, on every build                                     |
| HTML rendered at build time, hydrated by a script file, `src/mount.ts`   | Passes, with the policy unchanged                                                                                               |

The third is the decision.

- **No `client:*` directive, inline `<script>` or `<style>`, or `style=` attribute** in the site's HTML. The tool page's `<script src>` is bundled by Astro into a file under `/_astro/`, and `vite.build.assetsInlineLimit` and `build.inlineStylesheets` are set so nothing is inlined. A browser test checks every page for inline code.
- **`mount.ts` loads only the page's own tool,** by its slug, and hydrates it over the HTML the build rendered. Each tool's code is a chunk of its own, `tool-<slug>`, so a tool's page never loads another tool, and a browser test checks that. The PDF SDK loads only once a file is chosen.
- **New browser behaviour is a script file too.** The home page's search is `src/search.ts`: under 1 KB, with no React. Without scripts the home page is the full list, and the search box, hidden in the HTML, never appears.
- **Astro's hash-based policy was set aside** because the header would have to change with every build, and a `<meta>` policy, which Astro writes, can't set `frame-ancestors`.

### The same headers as the editors

- **`_headers` is written by the build** from build-config's `securityHeaders`, the editors' builder: the policy starts at `default-src 'none'`, and opens only `'wasm-unsafe-eval'`, for the PDF SDK's WebAssembly. It names no other origin, and allows no `blob:` or `data:` image: the image tools draw theirs on a canvas.
- **Hashed files are cached as immutable:** Astro's under `/_astro/`, and the SDK's under its version.

### Media tools on the family's headless SDKs

- **A media tool runs the family's SDK, headless:** the PDF tools run pdf-sdk's core, the image tools image-sdk's, the audio tools audio-sdk's, and the video tools video-sdk's, without their editors.
- **The image tools show pictures without opening the policy:** they draw the chosen image and the new one on a canvas, from bitmaps the SDK decodes, so `img-src` stays `'self'`, with no `blob:` or `data:`. build-config's `inlineImages` would open both together, which the tools don't need.
- **The audio tools play nothing:** they trim, join and fade with audio-sdk's session and write a WAV, the only container its processor writes, so the policy opens no `media-src`. A preview would play through Web Audio, which needs none either. A tool that converts between formats waits for the SDK to write a second one. - **The video tools play nothing either:** they trim, join, rotate and mute with video-sdk's session, which decodes and encodes every frame with WebCodecs in the SDK's own workers, and write MP4 or WebM, so the policy still opens no `media-src`, no `blob:` and no `wasm-unsafe-eval` for them. A preview would draw through the SDK's own output, on a canvas its worker draws into, with its sound through Web Audio, which needs none of those either. Each page says what the tools open and save, the SDK's limits, and what this browser can't encode.
- Small text and developer tools will use headless SDKs of their own, beginning with text-sdk in the sdk-core repository.
- **An SDK's workers, WebAssembly and data are served from the site's own origin,** under the SDK's version, such as `/pdf-sdk/0.8.2/`, as the editors serve them. The build copies them there, and the `hm-self-hosted` condition leaves the copies the SDK would otherwise inline out of the bundle. The policy then needs no `blob:` worker, and an upgrade can't meet a stale cached file.
- **`third-party-licenses.txt` is generated from the browser bundle and the SDK's assets,** as in the editors.

### No ads, no analytics, no accounts

- **The site has no ads and no analytics,** sets nothing on the device, and so needs no consent banner ([ADR 0005](0005-analytics-and-consent.md)). How the site is paid for is still open.
- **The footer says so plainly:** no accounts, no ads, no tracking, and files never leave the device.
- **A browser test fails on any request to another origin,** with the same fixture as the editors' tests.

### Accessible, and on the UI kit's tokens

- **Every page has a skip link to its content,** a header, one main area and a footer, a visible focus ring, and reflows at 320 pixels wide without sideways scrolling. Each tool's page links back to the list.
- **Light or dark follows the system's setting,** with the site's teal accent on ui's built-in themes, written as a static stylesheet.
- **The site's CSS uses ui's `--hm-*` tokens** and `app-` classes, as the editors' does ([ADR 0001](0001-one-repository-and-its-layout.md)).

### Tested on the build, as Cloudflare serves it

- **The browser tests serve `dist/` with `preview/serve.ts`,** a small server that applies the rules in `dist/_headers` to each path, serves a folder's `index.html` at its address with the last slash, and `404.html` for anything else, as Cloudflare does. `smokeConfig` in build-config takes the command, with `serve`, since the hub has no `vite preview`.
- **They cover what the site adds:** the headers and no other origin, each page's HTML, the search with and without scripts, the layout's accessibility, the 404 page, the sitemap, which code each page loads, and each tool end to end, with PDFs written by the test.

### Astro's own Vite

Astro 7.4 brings Vite 8.4, a release ahead of the catalog's 8.3 that the editors use, so the lockfile holds both. That's accepted:

- **Vite runs only at build time** and never reaches a page.
- **`pnpm check:single-copy` checks what ships:** the family's packages and React, of which the hub bundles one copy each, the same ui and sdk-core as the editors. It doesn't look at build tools.
- **build-config's Vite plugins work under Astro's Vite unchanged,** and type-check against it.
- **The catalog's Vite moves on its own schedule,** with the editors. If it ever needs to match Astro's, that's a catalog change of its own.

## Alternatives considered

- **The cancelled static page:** a list of links, with no build step. It can't grow into many tools, each with its own indexable page, without writing every page by hand.
- **Next.js:** inline scripts in every page, which the policy forbids.
- **Plain Vite with one HTML entry per tool:** possible, with a hand-written renderer for each page's head and tool, which Astro already is.
- **Astro islands with a nonce:** a nonce needs a server to make one per response, and the site is static files.
- **Astro islands, with `'unsafe-inline'`:** it would end the policy's protection against injected script, which is the reason for the policy.
- **The tools inside the editors:** each editor is a full-screen app on its own subdomain, built around one file type; a small tool needs a page of its own that loads fast.

## Consequences

- **A new tool is one catalogue entry and one component,** with its tests, in one pull request. Its page, card, search entry and sitemap line follow from the entry.
- **The site keeps the editors' strict policy,** and its tests fail if a page breaks it.
- **The site adds a toolchain,** Astro, with its own Vite and its type checker, `astro check`, which the hub's `typecheck` and `build` run. Its upgrades are the hub's alone.
- **Hydration is the site's own code,** about 30 lines in `mount.ts`, instead of Astro's directives. A tool must render without the browser, so that the build can render it.
- **Ads, analytics and the editors' move onto the apex** are each a decision for Huss, and a record of their own if they come.
