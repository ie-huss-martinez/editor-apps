// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TrimAudio from "./Tool.tsx";

/** The export, held until a test lets it finish. */
let releaseExport: (blob: Blob) => void = () => undefined;

// Three seconds at 1,000 Hz, without the SDK: the form is what's under test.
vi.mock("../audio/sdk.ts", () => ({
  openRecording: async (file: File) => ({
    file,
    sampleRate: 1_000,
    channels: 1,
    frames: 3_000,
    codec: "pcm",
    clipKey: "c1",
    warnings: [],
    close: () => undefined,
    session: {},
  }),
  exportRecording: () =>
    new Promise<Blob>((resolve) => {
      releaseExport = resolve;
    }),
  errorText: () => "The SDK's error.",
}));

// React's act() needs this flag in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<TrimAudio />));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:trimmed");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input.");
  const file = new File(["RIFF"], "talk.wav", { type: "audio/wav" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** The text field a visible label names, through its `for`. */
function fieldLabelled(text: string): HTMLInputElement {
  const label = [...container.querySelectorAll("label")].find(
    (candidate) => candidate.textContent === text,
  );
  const field = label && container.querySelector<HTMLInputElement>(`[id="${label.htmlFor}"]`);
  if (!field) throw new Error(`No field with a visible label "${text}".`);
  return field;
}

function button(name: RegExp): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((candidate) =>
    name.test(candidate.textContent ?? ""),
  );
  if (!found) throw new Error(`No button ${name}.`);
  return found;
}

describe("Trim Audio's form", () => {
  it("labels the start and end with visible text", () => {
    expect(fieldLabelled("Start").value).toBe("0:00");
    expect(fieldLabelled("End").value).toBe("0:03.00");
  });

  it("holds the times and the format while the file is made, and frees them after", async () => {
    await act(async () => button(/^Trim audio$/).click());
    const formats = () => [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    expect(fieldLabelled("Start").disabled).toBe(true);
    expect(fieldLabelled("End").disabled).toBe(true);
    expect(formats().map((radio) => radio.disabled)).toEqual([true, true, true]);

    await act(async () => releaseExport(new Blob(["RIFF"])));
    expect(fieldLabelled("Start").disabled).toBe(false);
    expect(formats().map((radio) => radio.disabled)).toEqual([false, false, false]);
    expect(container.querySelector("a[download]")?.getAttribute("download")).toBe(
      "talk-trimmed.wav",
    );
  });
});
