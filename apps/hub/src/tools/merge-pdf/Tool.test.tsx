// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MergePdf from "./Tool.tsx";

/** The names of the files whose thumbnails were released. */
const released: string[] = [];

/** The merge's build, held until a test lets it finish. */
let releaseBuild: (blob: Blob) => void = () => undefined;

// A PDF of one page per file, without the SDK: the list is what's under test.
vi.mock("../pdf/sdk.ts", () => ({
  checkFileCount: () => undefined,
  openPdf: async (file: File) => ({
    file,
    pageCount: 1,
    thumbs: { render: async () => undefined, release: () => released.push(file.name) },
  }),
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
  released.length = 0;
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

/** The listed files' names, in order. */
function listed(): string[] {
  return [...container.querySelectorAll(".app-pdf-card-name")].map(
    (name) => name.textContent ?? "",
  );
}

function card(name: string): HTMLElement {
  const found = [...container.querySelectorAll<HTMLElement>("[data-card-id]")].find((candidate) =>
    candidate.textContent?.includes(name),
  );
  if (!found) throw new Error(`${name} isn't listed.`);
  return found;
}

/** Presses a key on a listed file's card, as the grid's keyboard does. */
async function press(name: string, key: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    card(name).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
  });
}

function button(name: RegExp): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((candidate) =>
    name.test(candidate.getAttribute("aria-label") ?? candidate.textContent ?? ""),
  );
  if (!found) throw new Error(`No button ${name}.`);
  return found;
}

describe("Merge PDF's grid", () => {
  it("removes a file with Delete, moves focus to the next card and frees the file's thumbnails", async () => {
    await add("a.pdf", "b.pdf", "c.pdf");
    expect(listed()).toEqual(["a.pdf", "b.pdf", "c.pdf"]);
    await press("a.pdf", "Delete");
    expect(listed()).toEqual(["b.pdf", "c.pdf"]);
    expect(released).toEqual(["a.pdf"]);
    expect(document.activeElement).toBe(card("b.pdf"));
  });

  it("goes back to choosing files once the last one is removed, and lists a file added then", async () => {
    await add("a.pdf");
    await press("a.pdf", "Delete");
    expect(listed()).toEqual([]);
    expect(container.querySelector('input[type="file"]')).not.toBeNull();
    await add("b.pdf");
    expect(listed()).toEqual(["b.pdf"]);
  });

  it("removes with a card's Remove button the same way", async () => {
    await add("a.pdf", "b.pdf");
    await act(async () => button(/^Remove a\.pdf$/).click());
    expect(listed()).toEqual(["b.pdf"]);
  });

  it("moves a file with Alt and the arrow keys, and says so", async () => {
    await add("a.pdf", "b.pdf", "c.pdf");
    await press("a.pdf", "ArrowRight", { altKey: true });
    expect(listed()).toEqual(["b.pdf", "a.pdf", "c.pdf"]);
    expect(container.textContent).toContain("a.pdf moved to position 2 of 3.");
    await press("a.pdf", "ArrowLeft", { altKey: true });
    expect(listed()).toEqual(["a.pdf", "b.pdf", "c.pdf"]);
  });

  it("turns a file with its buttons, without moving it", async () => {
    await add("a.pdf", "b.pdf");
    await act(async () => button(/^Turn b\.pdf right$/).click());
    expect(listed()).toEqual(["a.pdf", "b.pdf"]);
  });

  it("doesn't change while the merge runs, by key or by button", async () => {
    await add("a.pdf", "b.pdf");
    await act(async () => button(/^Merge PDF$/).click());
    expect(button(/^Merge PDF$/).disabled).toBe(true);

    await press("a.pdf", "ArrowRight", { altKey: true });
    await press("a.pdf", "Delete");
    expect(listed()).toEqual(["a.pdf", "b.pdf"]);

    // Once it's done, the grid can change again: back to editing.
    await act(async () => releaseBuild(new Blob(["%PDF-"])));
    await act(async () => button(/^Back to editing$/).click());
    await press("a.pdf", "ArrowRight", { altKey: true });
    expect(listed()).toEqual(["b.pdf", "a.pdf"]);
  });

  it("frees every file's thumbnails when the tool goes", async () => {
    await add("a.pdf", "b.pdf");
    act(() => root.unmount());
    expect(released.sort()).toEqual(["a.pdf", "b.pdf"]);
    root = createRoot(container);
  });
});
