import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  headersFile,
  type PolicyOptions,
  securityHeaders,
} from "@editor-apps/build-config/headers";
import type { AstroIntegration } from "astro";

/**
 * Writes Cloudflare's `_headers` into the build, from the same builder as
 * the editors' (docs/adr/0005): the policy starts closed, and allows no
 * inline script or style. Astro's hashed files, under `/_astro/`, are
 * cached as immutable, and so are the `immutable` paths given, such as an
 * SDK's assets under its version, `/pdf-sdk/1.2.3/*`.
 */
export function responseHeaders(
  policy: PolicyOptions = {},
  immutable: readonly string[] = [],
): AstroIntegration {
  return {
    name: "editor-apps:headers",
    hooks: {
      "astro:build:done": ({ dir }) => {
        writeFileSync(
          fileURLToPath(new URL("_headers", dir)),
          headersFile(securityHeaders(policy), ["/_astro/*", ...immutable]),
        );
      },
    },
  };
}
