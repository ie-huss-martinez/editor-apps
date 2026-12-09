import type { VideoWarning } from "@hussmartinez/video-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOO_SHORT_TEXT } from "./files.ts";

// The wrapper's own rules, on a fake of the SDK's session and engine: what
// it refuses, which warnings it keeps, and what it asks the export for.
// The SDK's checks and messages are its real ones.

(globalThis as { __VIDEO_SDK_ASSETS_URL__?: string }).__VIDEO_SDK_ASSETS_URL__ = "/video-sdk/";

/** What the fake session's next inserts give: each file's length, and the warnings after it. */
interface Inserted {
  readonly duration: number;
  readonly warnings: readonly VideoWarning[];
}

const fake = {
  inserts: [] as Inserted[],
  openDuration: 3_000_000,
  probeDuration: 3_000_000,
  warnings: [] as readonly VideoWarning[],
  exports: [] as Record<string, unknown>[],
  destroyed: 0,
};

function sourceInfo(id: string, duration: number) {
  return {
    id,
    container: "webm",
    duration,
    video: { codec: "vp8", width: 320, height: 180, rotation: 0, frameRate: 30 },
    audio: null,
  };
}

vi.mock("@hussmartinez/video-sdk", async (actual) => {
  const sdk = await actual<typeof import("@hussmartinez/video-sdk")>();
  return {
    ...sdk,
    planFrames: () => 90,
    createVideoEngine: () => ({
      probe: async () => ({
        container: "webm",
        start: 0,
        duration: fake.probeDuration,
        tracks: 1,
        indexSize: 100,
        peakBitrate: 100_000,
        maxPacketSize: 1_000,
        video: {
          codec: "vp8",
          codedWidth: 320,
          codedHeight: 180,
          displayWidth: 320,
          displayHeight: 180,
          rotation: 0,
          frameRate: 30,
          packets: 90,
        },
        audio: null,
      }),
    }),
    createVideoProcessor: () => ({}),
    createVideoSession: () => {
      let count = 0;
      return {
        open: async () => sourceInfo("source-1", fake.openDuration),
        insert: async () => {
          const next = fake.inserts[count];
          count += 1;
          if (!next) throw new Error("No insert planned.");
          fake.warnings = next.warnings;
          return sourceInfo(`source-${count}`, next.duration);
        },
        getSnapshot: () => ({
          plan: {
            clips: [{ key: "clip-1", transform: {} }],
            output: { width: 320, height: 180, frameRate: { num: 30, den: 1 } },
          },
          warnings: fake.warnings,
        }),
        execute: () => undefined,
        undo: () => undefined,
        export: async (options: Record<string, unknown>) => {
          fake.exports.push(options);
          return { blob: new Blob(["v"]), container: options["container"] ?? "webm", size: 1 };
        },
        destroy: async () => {
          fake.destroyed += 1;
        },
      };
    },
  };
});

const { errorText, exportVideo, joinVideos, openVideo, probeVideo } = await import("./sdk.ts");

const file = (name: string) => new File(["v"], name, { type: "video/webm" });
const settings = { container: "mp4", quality: "medium" } as const;
const ignore = () => undefined;

beforeEach(() => {
  fake.inserts = [];
  fake.openDuration = 3_000_000;
  fake.probeDuration = 3_000_000;
  fake.warnings = [];
  fake.exports = [];
  fake.destroyed = 0;
});

describe("a video under a second", () => {
  it("isn't opened, and its session is closed", async () => {
    fake.openDuration = 999_999;
    const opening = openVideo(file("short.webm"));
    await expect(opening).rejects.toThrow();
    expect(errorText(await opening.catch((error: unknown) => error))).toBe(TOO_SHORT_TEXT);
    expect(fake.destroyed).toBe(1);
  });

  it("opens from one second", async () => {
    fake.openDuration = 1_000_000;
    const video = await openVideo(file("second.webm"));
    expect(video.frames).toBe(90);
  });

  it("isn't listed to join, and is named", async () => {
    fake.probeDuration = 500_000;
    const error = await probeVideo(file("short.webm")).catch((caught: unknown) => caught);
    expect(errorText(error)).toBe(`short.webm: ${TOO_SHORT_TEXT}`);
  });

  it("isn't joined, and is named, wherever it comes", async () => {
    fake.inserts = [
      { duration: 2_000_000, warnings: [] },
      { duration: 400_000, warnings: [] },
    ];
    const error = await joinVideos([file("a.webm"), file("b.webm")], settings, ignore).catch(
      (caught: unknown) => caught,
    );
    expect(errorText(error)).toBe(`b.webm: ${TOO_SHORT_TEXT}`);
    expect(fake.exports).toHaveLength(0);
    expect(fake.destroyed).toBe(1);
  });
});

describe("joinVideos' warnings", () => {
  it("keeps each insert's, though the session keeps only the last's, naming each file's own", async () => {
    const sound: VideoWarning = {
      type: "audioUndecodable",
      source: "source-1",
      codec: "mp4a.40.2",
    };
    const clips: VideoWarning = { type: "limit", limit: "maxClips", actual: 3 };
    fake.inserts = [
      { duration: 1_000_000, warnings: [sound] },
      { duration: 1_000_000, warnings: [clips] },
      { duration: 1_000_000, warnings: [clips] },
    ];
    const joined = await joinVideos(
      [file("a.mp4"), file("b.webm"), file("c.webm")],
      settings,
      ignore,
    );
    expect(joined.warnings).toHaveLength(2);
    expect(joined.warnings[0]).toMatch(/^a\.mp4: This browser can't play this video's sound/);
    expect(joined.warnings[1]).toMatch(/^This video has 3 clips\./);
  });
});

describe("the container asked of the SDK", () => {
  it("is none for MP4, so it saves WebM where the browser can't write MP4", async () => {
    fake.inserts = [{ duration: 1_000_000, warnings: [] }];
    await joinVideos([file("a.webm")], settings, ignore);
    const video = await openVideo(file("b.webm"));
    await exportVideo(video, [], settings, ignore);
    expect(fake.exports).toHaveLength(2);
    for (const options of fake.exports) expect(options).not.toHaveProperty("container");
  });

  it("is WebM by name", async () => {
    const video = await openVideo(file("b.webm"));
    await exportVideo(video, [], { container: "webm", quality: "low" }, ignore);
    expect(fake.exports[0]).toMatchObject({ container: "webm", quality: "low" });
  });
});
