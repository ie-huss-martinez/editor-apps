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

/**
 * Says, above the tool, that it couldn't start, such as when its code
 * didn't load on a dropped connection: the form the build rendered would
 * otherwise sit there and do nothing.
 */
function showLoadError(tool: HTMLElement): void {
  const message = document.createElement("p");
  message.className = "app-tool-error";
  message.setAttribute("role", "alert");
  message.textContent = "This tool couldn't load. Check the connection, then reload the page.";
  tool.before(message);
}

if (root && load) {
  let Tool: ComponentType | undefined;
  try {
    ({ default: Tool } = await load());
  } catch {
    showLoadError(root);
  }
  if (Tool) hydrateRoot(root, createElement(Hydrated, null, createElement(Tool)));
}
