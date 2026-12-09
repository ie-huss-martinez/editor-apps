// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JoinVideo from "./Tool.tsx";

/** The join, held until a test lets it finish, and the signal it was given. */
let releaseJoin: () => void = () => undefined;
let joinSignal: AbortSignal | undefined;

// A probe of one second per file, without the SDK: the list is what's under test.
vi.mock("../video/sdk.ts", () => ({
  checkFileCount: () => undefined,
  probeVideo: async (file: File) => ({
    file,
    container: "webm",
    seconds: 1,
    width: 320,
    height: 180,
    videoCodec: "vp8",
    hasAudio: true,
    warnings: file.name.startsWith("large") ? ["This video's picture is large."] : [],
  }),
  joinVideos: (_files: File[], _settings: unknown, _onProgress: unknown, signal: AbortSignal) => {
    joinSignal = signal;
    return new Promise((resolve) => {
      releaseJoin = () =>
        resolve({ blob: new Blob(["v"]), container: "webm", size: 1, seconds: 2, warnings: [] });
    });
  },
  errorText: () => "The SDK's error.",
}));

// React's act() needs this flag in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// happy-dom has no WebCodecs or workers: without them the page would refuse every video.
const codecs = { isConfigSupported: async () => ({ supported: true }) };
for (const name of ["VideoDecoder", "VideoEncoder", "AudioDecoder", "AudioEncoder", "Worker"]) {
  (globalThis as Record<string, unknown>)[name] ??= codecs;
}

let container: HTMLElement;
let root: Root;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<JoinVideo />));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:joined");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  joinSignal = undefined;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** Chooses videos, as the file input does, and waits until they're listed. */
async function add(...names: string[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input.");
  const files = names.map((name) => new File(["v"], name, { type: "video/webm" }));
  Object.defineProperty(input, "files", { value: files, configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/** The listed videos' names, in order, with the selected one marked `*`. */
function listed(): string[] {
  return [...container.querySelectorAll<HTMLElement>('[data-hm-cell="item"]')].map((cell) => {
    const row = cell.closest('[role="row"]') ?? cell;
    const name = cell.querySelector(".app-file-name")?.textContent ?? "";
    return row.getAttribute("aria-selected") === "true" ? `${name}*` : name;
  });
}

/** Presses a key on a listed video, as the list's keyboard does. */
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

describe("Join Video's list", () => {
  it("selects the next video when the selected one is removed, and so on to empty", async () => {
    await add("a.webm", "b.webm");
    expect(listed()).toEqual(["a.webm*", "b.webm"]);
    await act(async () => button(/^Remove$/).click());
    expect(listed()).toEqual(["b.webm*"]);
    await press("b.webm", "Delete");
    expect(listed()).toEqual([]);
    // Focus goes to where more videos are chosen, never to the page.
    expect(document.activeElement).toBe(button(/^Choose videos$/));
  });

  it("keeps keyboard focus on Choose videos once the chosen files are read", async () => {
    button(/^Choose videos$/).focus();
    await add("a.webm", "b.webm");
    expect(listed()).toEqual(["a.webm*", "b.webm"]);
    // It was disabled while they were read, with focus on Cancel, which is gone.
    expect(document.activeElement).toBe(button(/^Choose videos$/));
  });

  it("shows what the SDK warns of each listed video, named by its file", async () => {
    await add("a.webm", "large.webm");
    const hints = [...container.querySelectorAll(".app-tool-hint")].map((hint) => hint.textContent);
    expect(hints).toContain("large.webm: This video's picture is large.");
    expect(hints.filter((hint) => hint?.startsWith("a.webm:"))).toEqual([]);
    await press("large.webm", "Delete");
    expect(container.textContent).not.toContain("This video's picture is large.");
  });

  it("doesn't change while the join runs, by key or by button", async () => {
    await add("a.webm", "b.webm");
    await act(async () => button(/^Join 2 videos$/).click());
    expect(button(/^Join 2 videos$/).disabled).toBe(true);
    expect(button(/^Move down$/).disabled).toBe(true);
    expect(button(/^Remove$/).disabled).toBe(true);

    await press("a.webm", "ArrowDown", { altKey: true });
    await press("a.webm", "Delete");
    expect(listed()).toEqual(["a.webm*", "b.webm"]);

    // Once it's done, the list can change again.
    await act(async () => releaseJoin());
    expect(container.querySelector('a[download="joined.webm"]')).not.toBeNull();
    await press("a.webm", "ArrowDown", { altKey: true });
    expect(listed().map((name) => name.replace("*", ""))).toEqual(["b.webm", "a.webm"]);
  });

  it("stops the join on Remove all, and shows nothing it made after", async () => {
    await add("a.webm", "b.webm");
    await act(async () => button(/^Join 2 videos$/).click());
    await act(async () => button(/^Remove all$/).click());
    expect(joinSignal?.aborted).toBe(true);
    expect(listed()).toEqual([]);
    expect(document.activeElement).toBe(button(/^Choose videos$/));
    await act(async () => releaseJoin());
    expect(container.querySelector("a[download]")).toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
