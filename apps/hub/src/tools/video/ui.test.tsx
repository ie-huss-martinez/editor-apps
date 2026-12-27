// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type BrowserSupport,
  supportText,
  useVideoWork,
  type VideoResult,
  type VideoWork,
} from "./ui.tsx";

// The SDK isn't needed: the work under test is given to `run` directly.
vi.mock("./sdk.ts", () => ({ errorText: () => "The SDK's error." }));

// React's act() needs this flag in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
let work: VideoWork;

function Probe() {
  work = useVideoWork();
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
  act(() => root?.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function made(name: string): VideoResult {
  return {
    blob: new Blob([name]),
    name,
    seconds: 1,
    container: "mp4",
    asked: "mp4",
    size: name.length,
  };
}

/** Runs work as a tool does: it keeps what the run resolves to, if anything. */
function runAndKeep(making: Promise<VideoResult>): Promise<void> {
  return work
    .run("building", () => making)
    .then((value) => {
      if (value) work.finish(value);
    });
}

describe("useVideoWork's run", () => {
  it("drops the value of a run that was replaced, even when it finishes last", async () => {
    const first = deferred<VideoResult>();
    const second = deferred<VideoResult>();
    let firstDone!: Promise<void>;
    let secondDone!: Promise<void>;
    await act(async () => {
      firstDone = runAndKeep(first.promise);
      secondDone = runAndKeep(second.promise);
    });
    await act(async () => {
      second.resolve(made("second.mp4"));
      await secondDone;
    });
    await act(async () => {
      first.resolve(made("first.mp4"));
      await firstDone;
    });
    expect(work.result?.name).toBe("second.mp4");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("never starts work that was stopped while the SDK was loading", async () => {
    const task = vi.fn(async () => made("never.mp4"));
    let done!: Promise<unknown>;
    await act(async () => {
      done = work.run("building", task);
      // Before the SDK's module has arrived.
      work.clear();
      await done;
    });
    expect(task).not.toHaveBeenCalled();
    expect(work.busy).toBeUndefined();
  });

  it("stops the run in flight on clear, and drops its value", async () => {
    const making = deferred<VideoResult>();
    let signal!: AbortSignal;
    let done!: Promise<void>;
    await act(async () => {
      done = work
        .run("building", async (_sdk, given) => {
          signal = given;
          return making.promise;
        })
        .then((value) => {
          if (value) work.finish(value);
        });
    });
    expect(work.busy).toBe("building");
    await act(async () => work.clear());
    expect(signal.aborted).toBe(true);
    expect(work.busy).toBeUndefined();
    await act(async () => {
      making.resolve(made("stale.mp4"));
      await done;
    });
    expect(work.result).toBeUndefined();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("says it stopped on Cancel, and shows nothing it made after", async () => {
    const making = deferred<VideoResult>();
    let done!: Promise<void>;
    await act(async () => {
      done = runAndKeep(making.promise);
    });
    await act(async () => work.cancel());
    expect(work.cancelled).toBe(true);
    await act(async () => {
      making.resolve(made("late.mp4"));
      await done;
    });
    expect(work.result).toBeUndefined();
  });

  it("stops work and makes no URL once the tool has gone", async () => {
    const making = deferred<VideoResult>();
    let signal!: AbortSignal;
    let done!: Promise<unknown>;
    await act(async () => {
      done = work.run("building", async (_sdk, given) => {
        signal = given;
        return making.promise;
      });
    });
    const finish = work.finish;
    act(() => root.unmount());
    expect(signal.aborted).toBe(true);
    making.resolve(made("gone.mp4"));
    expect(await done).toBeUndefined();
    finish(made("gone.mp4"));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    // Already unmounted: the cleanup has nothing to do.
    root = createRoot(document.createElement("div"));
  });

  it("shows the SDK's text for an error, never the error's own message", async () => {
    await act(async () => {
      await work.run("building", async () => {
        throw new Error("<script>from the file</script>");
      });
    });
    expect(work.error).toBe("The SDK's error.");
  });
});

describe("the line on what this browser saves", () => {
  const all: BrowserSupport = { webCodecs: true, h264: true, aac: true, vp: true, opus: true };

  it("says MP4 falls back to WebM without H.264, as the SDK does when MP4 isn't named", () => {
    expect(supportText({ ...all, h264: false })).toBe(
      "In this browser: WebM only. It has no H.264 encoder, so it saves WebM even when MP4 is chosen.",
    );
  });

  it("says when WebM can't be saved, which is asked by name and has no fallback", () => {
    expect(supportText({ ...all, vp: false })).toMatch(/^In this browser: MP4 only\./);
    expect(supportText({ ...all, opus: false })).toMatch(/^In this browser: MP4 only\./);
    // Without sound, WebM needs no Opus.
    expect(supportText({ ...all, opus: false }, false)).toBe("In this browser: MP4 or WebM.");
    expect(supportText({ ...all, h264: false, vp: false })).toMatch(/can't make videos/);
  });

  it("speaks of sound only for a file with sound", () => {
    expect(supportText(all)).toBe("In this browser: MP4, with AAC sound, or WebM.");
    expect(supportText({ ...all, aac: false })).toMatch(/^In this browser: MP4 with Opus sound/);
    expect(supportText({ ...all, aac: false }, false)).toBe("In this browser: MP4 or WebM.");
  });

  it("claims nothing a browser wouldn't say", () => {
    expect(supportText({ ...all, h264: undefined })).toBe(
      "In this browser: MP4 or WebM, as its encoders allow.",
    );
    expect(supportText({ ...all, vp: undefined }, false)).toBe(
      "In this browser: MP4 or WebM, as its encoders allow.",
    );
  });
});
