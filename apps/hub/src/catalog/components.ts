import type { ComponentType } from "react";
import { slugOf, type ToolModule } from "./slugs.ts";

/**
 * Each tool's component, found by its folder: `src/tools/<slug>/Tool.tsx`,
 * with the component as its default export, keyed by slug.
 *
 * For the build only, which renders each tool to its page's HTML: it holds
 * every tool's code. Import it from `.astro` files, never from a script the
 * browser runs; `loaders.ts` is the browser's.
 */
export const TOOL_COMPONENTS: Readonly<Record<string, ComponentType>> = Object.fromEntries(
  Object.entries(import.meta.glob<ToolModule>("../tools/*/Tool.tsx", { eager: true })).map(
    ([file, module]) => [slugOf(file), module.default],
  ),
);
