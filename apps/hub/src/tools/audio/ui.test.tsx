// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AudioWork, useAudioWork } from "./ui.tsx";

// The SDK isn't needed: the work under test is given to `run` directly.
vi.mock("./sdk.ts", () => ({ errorText: () => "The SDK's error." }));

// React's act() needs this flag in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
let work: AudioWork;

/** The hook, and a button standing for the drop zone's, which focus returns to. */
function Probe() {
  work = useAudioWork();
  return (
    <button type="button" ref={work.chooser} disabled={work.busy !== undefined}>
      Choose a recording
    </button>
  );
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
      if (blob) work.finish({ blob, name, seconds: 1, sampleFormat: "pcm16" });
    });
}

describe("useAudioWork's run", () => {
  it("never starts work stopped while the SDK loads", async () => {
    const started = vi.fn(async () => new Blob());
    let value: Blob | undefined = new Blob();
    await act(async () => {
      const running = work.run("building", started);
      work.cancel();
      value = await running;
    });
    expect(started).not.toHaveBeenCalled();
    expect(value).toBeUndefined();
  });

  it("drops the value of a run that was replaced, even when it finishes last", async () => {
    const first = deferred<Blob>();
    const second = deferred<Blob>();
    let firstDone!: Promise<void>;
    let secondDone!: Promise<void>;
    await act(async () => {
      firstDone = runAndKeep(first.promise, "first.wav");
      secondDone = runAndKeep(second.promise, "second.wav");
    });
    await act(async () => {
      second.resolve(new Blob(["second"]));
      await secondDone;
    });
    await act(async () => {
      first.resolve(new Blob(["first"]));
      await firstDone;
    });
    expect(work.result?.name).toBe("second.wav");
    expect(work.busy).toBeUndefined();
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
    // afterEach unmounts again: give it a root to unmount.
    root = createRoot(container);
  });
});

describe("useAudioWork's clear", () => {
  it("stops the work running, so a change made meanwhile never gets an older file", async () => {
    const made = deferred<Blob>();
    let signal: AbortSignal | undefined;
    let done!: Promise<void>;
    await act(async () => {
      done = work
        .run("building", (_sdk, given) => {
          signal = given;
          return made.promise;
        })
        .then((blob) => {
          if (blob) work.finish({ blob, name: "old.wav", seconds: 1, sampleFormat: "pcm16" });
        });
    });
    expect(work.busy).toBe("building");

    act(() => work.clear());
    expect(signal?.aborted).toBe(true);
    expect(work.busy).toBeUndefined();

    await act(async () => {
      made.resolve(new Blob(["made before the change"]));
      await done;
    });
    expect(work.result).toBeUndefined();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});

describe("useAudioWork's cancel", () => {
  it("stops the work, says so, and gives focus to the drop zone's button", async () => {
    const made = deferred<Blob>();
    let signal: AbortSignal | undefined;
    await act(async () => {
      void work.run("building", (_sdk, given) => {
        signal = given;
        return made.promise;
      });
    });
    act(() => work.cancel());
    expect(signal?.aborted).toBe(true);
    expect(work.busy).toBeUndefined();
    expect(work.cancelled).toBe(true);
    expect(document.activeElement).toBe(container.querySelector("button"));
  });
});
