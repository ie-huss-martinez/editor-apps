# Tools site (`apps/hub`)

The site on the apex domain: small tools that run in the browser, one page each at `/tools/<slug>/`, and links to the editors. No accounts, no ads, no analytics, and no request to another origin. It's built with Astro's static output, with React for the tools ([ADR 0013](../../docs/adr/0013-a-site-of-browser-tools-on-the-apex-domain.md)).

## Layout

| Path                         | What it holds                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/catalog/tools.ts`       | The catalogue: each tool's slug, name, lines, category and search words                                     |
| `src/tools/<slug>/Tool.tsx`  | Each tool's component, with its pure logic and unit tests beside it                                         |
| `src/tools/pdf/`             | What the PDF tools share: pdf-sdk's headless core, loaded once a file is chosen, and their common UI        |
| `src/tools/image/`           | What the image tools share: image-sdk's headless core, loaded once a file is chosen, their common UI, and marking a region on a picture |
| `src/tools/audio/`           | What the audio tools share: audio-sdk's headless core, loaded once a file is chosen, their common UI, and reading typed times |
| `src/tools/video/`           | What the video tools share: video-sdk's headless core, loaded once a file is chosen, their common UI, and what this browser can encode |
| `src/tools/names.ts`         | Cleaning a person's file name into the name of a file a tool makes                                          |
| `src/pages/`                 | The home page, each tool's page, the 404 page, `sitemap.xml` and `robots.txt`                               |
| `src/layouts/Base.astro`     | Every page's head, skip link, header, main area and footer                                                  |
| `src/mount.ts`               | Hydrates the page's own tool over the HTML the build rendered                                               |
| `src/search.ts`              | The home page's search                                                                                      |
| `headers.ts`, `sdk-assets.ts`| Astro integrations: the `_headers` file, and each SDK's assets served from the site's origin, under its version |
| `preview/`                   | A server for the build that applies `dist/_headers`, as Cloudflare does, for the browser tests              |
| `e2e/`                       | The browser tests: the site, the tools, the image and audio tools on images and recordings the tests write, and the video tools on the clips in `e2e/fixtures/`, which `e2e/make-fixtures.sh` makes |

## Adding a tool

1. Add its entry to `src/catalog/tools.ts`, with a slug that will never change.
2. Add `src/tools/<slug>/Tool.tsx`, whose default export is the tool. It must render without the browser: the build renders it to the page's HTML, and `mount.ts` hydrates it. Touch the browser only in effects and event handlers.
3. Put its logic in a plain module beside it, with unit tests, and add a test of it end to end in `e2e/tools.spec.ts`, or `e2e/image-tools.spec.ts` for an image tool, `e2e/audio-tools.spec.ts` for an audio tool and `e2e/video-tools.spec.ts` for a video tool.

The tool's page, card, search entry and sitemap line follow from the entry. A unit test fails on an entry without a component, or a component without an entry.

A tool that uses an SDK imports its SDK module only when a file is chosen, as `src/tools/pdf/sdk.ts`, `src/tools/image/engine.ts`, `src/tools/audio/sdk.ts` and `src/tools/video/sdk.ts` are, and reads where the site serves the SDK's workers from its own constant, such as `__IMAGE_SDK_ASSETS_URL__` (`src/env.d.ts`). The image tools draw every preview on a canvas, from bitmaps the SDK decodes, so the policy allows no `blob:` or `data:` image. The audio tools play nothing, so it opens no `media-src`; they write WAV files, the only container audio-sdk writes. The video tools play nothing either: video-sdk decodes and encodes every frame with WebCodecs in its own workers, which need only `worker-src 'self'`, and writes MP4 or WebM.

**Never use Astro's `client:*` directives, an inline `<script>` or `<style>`, or a `style=` attribute.** The policy allows only the site's own files, so they're blocked in the browser; the browser tests check every page for them. New browser behaviour is a script file, like `search.ts`.

## Develop

```sh
pnpm --filter @editor-apps/hub dev        # Astro's dev server, without the policy
pnpm --filter @editor-apps/hub test       # unit tests
pnpm --filter @editor-apps/hub build      # astro check, then the build in dist/
pnpm --filter @editor-apps/hub preview    # the build, with its headers, at http://127.0.0.1:4188/
pnpm --filter @editor-apps/hub test:e2e   # the browser tests on the build, in the pinned image
```

The dev server sends no policy. Check anything that touches scripts or styles on the build, with `preview` or the browser tests.

## Deploy

Workers Builds deploys the Worker `forfreedom-home` on a push to `main` that changes its watch paths ([docs/deploy.md](../../docs/deploy.md)).
