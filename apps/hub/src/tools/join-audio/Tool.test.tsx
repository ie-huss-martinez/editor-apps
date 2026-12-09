// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JoinAudio from "./Tool.tsx";

/** The join, held until a test lets it finish. */
let releaseJoin: (blob: Blob) => void = () => undefined;

// A second of audio per file, without the SDK: the list is what's under test.
vi.mock("../audio/sdk.ts", () => ({
  checkFileCount: () => undefined,
  probeRecording: async (file: File) => ({ file, seconds: 1, codec: "pcm" }),
  joinRecordings: () =>
    new Promise((resolve) => {
      releaseJoin = (blob) => resolve({ blob, seconds: 2 });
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
  act(() => root.render(<JoinAudio />));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:joined");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** Chooses recordings, as the file input does, and waits until they're listed. */
async function add(...names: string[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input.");
  const files = names.map((name) => new File(["RIFF"], name, { type: "audio/wav" }));
  Object.defineProperty(input, "files", { value: files, configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/** The listed files' names, in order, with the selected one marked `*`. */
function listed(): string[] {
  return [...container.querySelectorAll<HTMLElement>('[data-hm-cell="item"]')].map((cell) => {
    const row = cell.closest('[role="row"]') ?? cell;
    const name = cell.querySelector(".app-file-name")?.textContent ?? "";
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
    cell.focus();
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

describe("Join Audio's list", () => {
  it("selects the next recording when the selected one is removed with Delete", async () => {
    await add("a.wav", "b.wav", "c.wav");
    expect(listed()).toEqual(["a.wav*", "b.wav", "c.wav"]);
    await press("a.wav", "Delete");
    expect(listed()).toEqual(["b.wav*", "c.wav"]);
  });

  it("selects a recording added after the last one was removed with Delete", async () => {
    await add("a.wav");
    await press("a.wav", "Delete");
    expect(listed()).toEqual([]);
    await add("b.wav");
    expect(listed()).toEqual(["b.wav*"]);
    expect(button(/^Remove$/).disabled).toBe(false);
  });

  it("gives focus to the drop zone's button when the last recording is removed", async () => {
    await add("a.wav");
    await press("a.wav", "Delete");
    expect(document.activeElement).toBe(button(/^Choose recordings$/));

    await add("b.wav");
    const remove = button(/^Remove$/);
    await act(async () => {
      remove.focus();
      remove.click();
    });
    expect(document.activeElement).toBe(button(/^Choose recordings$/));
  });

  it("doesn't change while the join runs, by key, by button or by format", async () => {
    await add("a.wav", "b.wav");
    await act(async () => button(/^Join 2 recordings$/).click());
    expect(button(/^Join 2 recordings$/).disabled).toBe(true);

    await press("a.wav", "ArrowDown", { altKey: true });
    await press("a.wav", "Delete");
    expect(listed()).toEqual(["a.wav*", "b.wav"]);
    const formats = [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    expect(formats.map((radio) => radio.disabled)).toEqual([true, true, true]);

    // Once it's done, the list can change again.
    await act(async () => releaseJoin(new Blob(["RIFF"])));
    await press("a.wav", "ArrowDown", { altKey: true });
    expect(listed().map((name) => name.replace("*", ""))).toEqual(["b.wav", "a.wav"]);
  });
});
