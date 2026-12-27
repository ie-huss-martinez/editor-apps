import { cpSync, existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { sdkPackageAssets } from "@editor-apps/build-config/vite";
import type { AstroIntegration } from "astro";

/** Where an SDK's assets are, and the path the site serves them at, as build-config gives them. */
type SdkAssets = ReturnType<typeof sdkPackageAssets>;

/** The dev server's content types for the SDK's assets. Production's come from Cloudflare. */
const CONTENT_TYPES: Record<string, string> = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
};

/** One SDK whose assets the site serves, and the constant its browser code reads their path from. */
export interface SelfHostedSdk {
  readonly assets: SdkAssets;
  /** Such as `__PDF_SDK_ASSETS_URL__`, declared in `src/env.d.ts`. */
  readonly define: `__${string}_ASSETS_URL__`;
}

/**
 * Serves SDKs' workers, WebAssembly and data files from the site's own
 * origin, as the editors do (`editorApp` in build-config): the build copies
 * each SDK's to its `assets.url`, under its version, the dev server serves
 * them at the same paths, and the browser code reads each path from the
 * SDK's own constant, for its `assetsUrl`. The policy then needs no `blob:`
 * worker.
 *
 * The `hm-self-hosted` condition swaps the SDKs' inlined workers and data
 * for a stub, so the build ships no unused copies of them (sdk-core
 * ADR 0060). Without `assetsUrl`, a worker would then fail to start.
 */
export function selfHostedSdks(sdks: readonly SelfHostedSdk[]): AstroIntegration {
  return {
    name: "editor-apps:sdk-assets",
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        updateConfig({
          vite: {
            define: Object.fromEntries(
              sdks.map(({ assets, define }) => [define, JSON.stringify(assets.url)]),
            ),
            // Vite's default client conditions, and the SDK's own. Astro
            // brings its own Vite, so its `defaultClientConditions` isn't
            // importable here.
            resolve: {
              conditions: ["module", "browser", "development|production", "hm-self-hosted"],
            },
          },
        });
      },
      "astro:server:setup": ({ server }) => {
        server.middlewares.use((request, response, next) => {
          let pathname: string;
          try {
            pathname = decodeURIComponent((request.url ?? "").split("?")[0] ?? "");
          } catch {
            // A malformed escape, such as %E0, isn't an asset.
            return next();
          }
          const assets = sdks.find((sdk) => pathname.startsWith(sdk.assets.url))?.assets;
          if (!assets) return next();
          const root = path.resolve(assets.from);
          const file = path.resolve(root, pathname.slice(assets.url.length));
          // Never outside the assets directory.
          if (!file.startsWith(root + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
            return next();
          }
          response.setHeader(
            "Content-Type",
            CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream",
          );
          response.end(readFileSync(file));
        });
      },
      "astro:build:done": ({ dir }) => {
        for (const { assets } of sdks) {
          if (!existsSync(assets.from)) {
            throw new Error(`The SDK's assets aren't there: ${assets.from}`);
          }
          cpSync(assets.from, fileURLToPath(new URL(assets.url.slice(1), dir)), {
            recursive: true,
          });
        }
      },
    },
  };
}
