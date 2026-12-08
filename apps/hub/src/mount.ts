import { type ComponentType, createElement, type ReactNode, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import { TOOL_LOADERS } from "./catalog/loaders.ts";

/**
 * Starts the page's tool over the HTML the build rendered for it. A script
 * file of the site's own does this, and not Astro's `client:` directives,
 * which put inline scripts in the page: the policy allows none
 * (docs/adr/0013).
 *
 * Once the tool has hydrated, its root gets `data-hydrated`, so the browser
 * tests act only on a tool that can answer.
 */
const root = document.getElementById("app-tool-root");
const load = TOOL_LOADERS[root?.dataset.tool ?? ""];

/** Renders the tool as it is, and marks the root once React has taken it over. */
function Hydrated({ children }: { readonly children: ReactNode }): ReactNode {
  useEffect(() => {
    root?.setAttribute("data-hydrated", "");
  }, []);
  return children;
}

if (root && load) {
  const { default: Tool }: { default: ComponentType } = await load();
  hydrateRoot(root, createElement(Hydrated, null, createElement(Tool)));
}
