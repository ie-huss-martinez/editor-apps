import { slugOf, type ToolModule } from "./slugs.ts";

/**
 * Each tool's component for the browser, keyed by slug, each loaded only on
 * its own tool's page: a page carries its own tool's code and no other's.
 * The build names each tool's chunk `tool-<slug>` (astro.config.ts), so the
 * browser tests can check that.
 */
export const TOOL_LOADERS: Readonly<Record<string, () => Promise<ToolModule>>> = Object.fromEntries(
  Object.entries(import.meta.glob<ToolModule>("../tools/*/Tool.tsx")).map(([file, load]) => [
    slugOf(file),
    load,
  ]),
);
