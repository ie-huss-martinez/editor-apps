// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MergePdf from "./Tool.tsx";

/** The merge's build, held until a test lets it finish. */
let releaseBuild: (blob: Blob) => void = () => undefined;

// A PDF of one page per file, without the SDK: the list is what's under test.
vi.mock("../pdf/sdk.ts", () => ({
  checkFileCount: () => undefined,
  openPdf: async (file: File) => ({ file, pageCount: 1 }),
  buildPdf: () =>
    new Promise<Blob>((resolve) => {
      releaseBuild = resolve;
    }),
  errorText: () => "The SDK's error.",
}));

// React's act() needs this flag in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<MergePdf />));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:merged");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** Chooses PDFs, as the file input does, and waits until they're listed. */
async function add(...names: string[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input.");
  const files = names.map((name) => new File(["%PDF-"], name, { type: "application/pdf" }));
  Object.defineProperty(input, "files", { value: files, configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/** The listed files' names, in order, with the selected one marked `*`. */
function listed(): string[] {
  return [...container.querySelectorAll<HTMLElement>('[data-hm-cell="item"]')].map((cell) => {
    const row = cell.closest('[role="row"]') ?? cell;
    const name = cell.querySelector(".app-pdf-file-name")?.textContent ?? "";
    return row.getAttribute("aria-selected") === "true" ? `${name}*` : name;
  });
}

/** Presses a key on a listed file, as the list's keyboard does. */
async function press(name: string, key: string, init: KeyboardEventInit = {}) {
  const cell = [...container.querySelectorAll<HTMLElement>('[data-hm-cell="item"]')].find(
    (candidate) => candidate.textContent?.includes(name),
  );
  if (!cell) throw new Error(`${name} isn't listed.`);
  await act(async () => {
    cell.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
  });
}

function button(name: RegExp): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((candidate) =>
    name.test(candidate.textContent ?? ""),
  );
  if (!found) throw new Error(`No button ${name}.`);
  return found;
}

describe("Merge PDF's list", () => {
  it("selects the next file when the selected one is removed with Delete", async () => {
    await add("a.pdf", "b.pdf", "c.pdf");
    expect(listed()).toEqual(["a.pdf*", "b.pdf", "c.pdf"]);
    await press("a.pdf", "Delete");
    expect(listed()).toEqual(["b.pdf*", "c.pdf"]);
  });

  it("selects a file added after the last one was removed with Delete", async () => {
    await add("a.pdf");
    await press("a.pdf", "Delete");
    expect(listed()).toEqual([]);
    await add("b.pdf");
    expect(listed()).toEqual(["b.pdf*"]);
  });

  it("removes with the Remove button the same way", async () => {
    await add("a.pdf", "b.pdf");
    await act(async () => button(/^Remove$/).click());
    expect(listed()).toEqual(["b.pdf*"]);
  });

  it("doesn't change while the merge runs, by key or by button", async () => {
    await add("a.pdf", "b.pdf");
    await act(async () => button(/^Merge 2 PDFs$/).click());
    expect(button(/^Merge 2 PDFs$/).disabled).toBe(true);

    await press("a.pdf", "ArrowDown", { altKey: true });
    await press("a.pdf", "Delete");
    expect(listed()).toEqual(["a.pdf*", "b.pdf"]);

    // Once it's done, the list can change again.
    await act(async () => releaseBuild(new Blob(["%PDF-"])));
    await press("a.pdf", "ArrowDown", { altKey: true });
    expect(listed().map((name) => name.replace("*", ""))).toEqual(["b.pdf", "a.pdf"]);
  });
});
