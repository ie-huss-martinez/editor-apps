import react from "@astrojs/react";
import { packageRoot, thirdPartyLicenses } from "@editor-apps/build-config/licenses";
import { sdkPackageAssets, themeStylesheet } from "@editor-apps/build-config/vite";
import { themeToCss } from "@hussmartinez/ui";
import { defineConfig } from "astro/config";
import { responseHeaders } from "./headers.ts";
import { selfHostedSdk } from "./sdk-assets.ts";
import { appConfig } from "./src/app.config.ts";
import { brandTheme } from "./src/theme.ts";

// The PDF tools run pdf-sdk's headless core, whose workers, WebAssembly and
// data files are served from the site's own origin, under the SDK's version.
const pdfSdk = sdkPackageAssets("@hussmartinez/pdf-sdk", import.meta.url);
// Absolute first: a relative directory has no node_modules to find.
const pdfSdkRoot = packageRoot(`${pdfSdk.from}/x`);

/** `src/tools/<slug>/Tool.tsx` → `<slug>`, for a tool's own chunk. */
function toolSlug(moduleId: string | null | undefined): string | undefined {
  return /\/src\/tools\/([a-z0-9-]+)\/Tool\.tsx$/.exec(moduleId ?? "")?.[1];
}

export default defineConfig({
  site: appConfig.url,
  output: "static",
  trailingSlash: "always",
  integrations: [
    react(),
    selfHostedSdk(pdfSdk),
    // WebAssembly for the PDF SDK's qpdf and pdf.js decoders: nothing else is
    // opened. The tools show no images, so img-src stays 'self'.
    responseHeaders({ wasm: true }, [`${pdfSdk.url}*`]),
  ],
  build: {
    // Every stylesheet is a file: the policy allows no inline style.
    inlineStylesheets: "never",
  },
  vite: {
    // Every script is a file too: nothing small enough to inline.
    build: { assetsInlineLimit: 0 },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              // Each tool's code is `tool-<slug>.<hash>.js`, so the browser
              // tests can check that a tool's page loads its own tool and no
              // other. Everything else keeps Astro's names.
              chunkFileNames: ({ facadeModuleId, name }) => {
                const slug = toolSlug(facadeModuleId);
                return `_astro/${slug ? `tool-${slug}` : name.replace(/[^\w.-]/g, "_")}.[hash].js`;
              },
            },
          },
        },
      },
    },
    plugins: [
      themeStylesheet(themeToCss(brandTheme)),
      // third-party-licenses.txt, from what the browser's bundle holds, and
      // the SDK's self-hosted assets, which ship without passing through it.
      thirdPartyLicenses(pdfSdkRoot ? [pdfSdkRoot] : []),
    ],
  },
});
