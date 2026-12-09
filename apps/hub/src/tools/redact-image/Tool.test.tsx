// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RedactImage from "./Tool.tsx";

/** The redaction's export, held until a test lets it finish, and the signal it was given. */
const exporting = vi.hoisted(() => ({
  release: (() => undefined) as (blob: Blob) => void,
  signal: undefined as AbortSignal | undefined,
}));

// An opened image without the SDK: the tool's own behaviour is under test.
vi.mock("../image/engine.ts", () => ({
  openImage: async (file: File) => ({
    file,
    id: "image-1",
    format: "png",
    width: 200,
    height: 100,
    metadata: { location: false, camera: false, timestamps: false, thumbnail: false, other: false },
    preview: { width: 200, height: 100, close: () => undefined },
    close: () => undefined,
  }),
  exportInKeptFormat: (
    _image: unknown,
    _commands: unknown,
    _progress: unknown,
    signal: AbortSignal,
  ) =>
    new Promise((resolve) => {
      exporting.signal = signal;
      exporting.release = (blob) => resolve({ blob, type: "png", fellBack: false });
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
  act(() => root.render(<RedactImage />));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:redacted");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input.");
  Object.defineProperty(input, "files", {
    value: [new File(["x"], "scan.png", { type: "image/png" })],
    configurable: true,
  });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function button(name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find(
    (candidate) => (candidate.getAttribute("aria-label") ?? candidate.textContent) === name,
  );
  if (!found) throw new Error(`No button "${name}".`);
  return found;
}

const areas = () => container.querySelectorAll('ol[aria-label="Areas to cover"] li').length;

describe("Redact Image", () => {
  it("can't change the areas while the new image is being made", async () => {
    await act(async () => button("Add this area").click());
    await act(async () => button("Redact image").click());

    const fields = container.querySelector("fieldset");
    expect(fields?.disabled).toBe(true);
    expect(button("Add this area").disabled).toBe(true);
    expect(button("Remove area 1").disabled).toBe(true);
    expect(container.querySelector("canvas")?.classList.contains("app-image-stage-disabled")).toBe(
      true,
    );
    // A click that slips through changes nothing.
    await act(async () => button("Add this area").click());
    expect(areas()).toBe(1);

    await act(async () => exporting.release(new Blob(["png"])));
    expect(fields?.disabled).toBe(false);
    expect(container.textContent).toContain("Download scan-redacted.png");
  });

  it("moves focus to a neighbour when an area is removed, and to Add this area after the last", async () => {
    await act(async () => button("Add this area").click());
    await act(async () => button("Add this area").click());
    expect(areas()).toBe(2);

    button("Remove area 2").focus();
    await act(async () => button("Remove area 2").click());
    expect(areas()).toBe(1);
    expect(document.activeElement).toBe(button("Remove area 1"));

    await act(async () => button("Remove area 1").click());
    expect(areas()).toBe(0);
    expect(document.activeElement).toBe(button("Add this area"));
  });

  it("moves focus to the area that takes a removed one's place", async () => {
    for (let added = 0; added < 3; added += 1) {
      await act(async () => button("Add this area").click());
    }
    button("Remove area 1").focus();
    await act(async () => button("Remove area 1").click());
    expect(areas()).toBe(2);
    expect(document.activeElement).toBe(button("Remove area 1"));
  });
});
