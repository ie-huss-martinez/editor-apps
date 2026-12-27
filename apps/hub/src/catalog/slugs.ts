import type { ComponentType } from "react";

/** What a tool's `Tool.tsx` exports. */
export type ToolModule = { readonly default: ComponentType };

/** `../tools/<slug>/Tool.tsx` → `<slug>`. */
export function slugOf(file: string): string {
  return file.split("/").at(-2) ?? "";
}
