// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ImageWork, useImageWork } from "./ui.tsx";

// The SDK isn't needed: the work under test is given to `run` directly.
vi.mock("./engine.ts", () => ({ errorText: () => "The SDK's error." }));

// React's act() needs this flag in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
let work: ImageWork;

function Probe() {
  work = useImageWork();
  return null;
}

/** A promise and the function that resolves it, so a test decides when work finishes. */
function deferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<Probe />));
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:made-${Math.random()}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** Runs work as a tool does: it keeps what the run resolves to, if anything. */
function runAndKeep(made: Promise<Blob>, name: string): Promise<void> {
  return work
    .run("building", () => made)
    .then((blob) => {
      if (blob) work.finish({ blob, name, type: "png", width: 1, height: 1 });
    });
}

describe("useImageWork's run", () => {
  it("drops the value of a run that was replaced, even when it finishes last", async () => {
    const first = deferred<Blob>();
    const second = deferred<Blob>();
    let firstDone!: Promise<void>;
    let secondDone!: Promise<void>;
    await act(async () => {
      firstDone = runAndKeep(first.promise, "first.png");
      secondDone = runAndKeep(second.promise, "second.png");
    });
    await act(async () => {
      second.resolve(new Blob(["second"]));
      await secondDone;
    });
    await act(async () => {
      first.resolve(new Blob(["first"]));
      await firstDone;
    });

    expect(work.result?.name).toBe("second.png");
    expect(work.busy).toBeUndefined();
    // The stale run made no object URL, so it has none to leak.
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("drops the value of work still running when the tool goes away", async () => {
    const made = deferred<Blob>();
    let value: Blob | undefined = new Blob();
    await act(async () => {
      void work
        .run("building", () => made.promise)
        .then((blob) => {
          value = blob;
        });
    });
    act(() => root.unmount());
    await act(async () => {
      made.resolve(new Blob(["late"]));
    });
    expect(value).toBeUndefined();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    // afterEach unmounts again: give it a root to unmount.
    root = createRoot(container);
  });

  it("keeps the value of the latest run", async () => {
    await act(async () => {
      await runAndKeep(Promise.resolve(new Blob(["only"])), "only.png");
    });
    expect(work.result?.name).toBe("only.png");
    expect(work.result?.url).toMatch(/^blob:made-/);
  });
});

describe("useImageWork's clear", () => {
  it("stops the work running, so an edit made meanwhile never gets an older result", async () => {
    const made = deferred<Blob>();
    let signal: AbortSignal | undefined;
    let done!: Promise<void>;
    await act(async () => {
      done = work
        .run("building", (_engine, given) => {
          signal = given;
          return made.promise;
        })
        .then((blob) => {
          if (blob) work.finish({ blob, name: "old.png", type: "png", width: 1, height: 1 });
        });
    });
    expect(work.busy).toBe("building");

    act(() => work.clear());
    expect(signal?.aborted).toBe(true);
    expect(work.busy).toBeUndefined();

    await act(async () => {
      made.resolve(new Blob(["made before the edit"]));
      await done;
    });
    expect(work.result).toBeUndefined();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
