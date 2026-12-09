import { beforeEach, describe, expect, it, vi } from "vitest";

/** What the fake engine did, and the thumbnail's hook, so a test can abort just as it resolves. */
const calls = vi.hoisted(() => ({
  released: [] as string[],
  closed: 0,
  onThumbnail: (() => undefined) as () => void,
}));

// The SDK's engine, without a worker: only the open path is under test.
vi.mock("@hussmartinez/image-sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hussmartinez/image-sdk")>()),
  createImageEngine: () => ({
    probe: async () => ({
      format: "png",
      stored: { width: 4, height: 2 },
      oriented: { width: 4, height: 2 },
      orientation: 1,
      frames: 1,
      hasAlpha: false,
      decodedPixelBound: 8,
      metadata: {},
      keepable: {},
    }),
    register: async (id: string) => ({ id, format: "png", width: 4, height: 2, frames: 1 }),
    thumbnail: async () => {
      calls.onThumbnail();
      return {
        width: 4,
        height: 2,
        close: () => {
          calls.closed += 1;
        },
      };
    },
    release: async (id: string) => {
      calls.released.push(id);
    },
    destroy: async () => undefined,
  }),
  createImageProcessor: () => ({ export: async () => new Blob(), destroy: async () => undefined }),
}));

// The build defines where the SDK's assets are; the fake engine doesn't read it.
vi.stubGlobal("__IMAGE_SDK_ASSETS_URL__", "/image-sdk/test/");
const { openImage } = await import("./engine.ts");

beforeEach(() => {
  calls.released = [];
  calls.closed = 0;
  calls.onThumbnail = () => undefined;
});

describe("openImage", () => {
  it("frees an image stopped just as its preview is made", async () => {
    const controller = new AbortController();
    calls.onThumbnail = () => controller.abort();
    await expect(
      openImage(new File(["x"], "a.png", { type: "image/png" }), controller.signal),
    ).rejects.toThrow();
    expect(calls.closed).toBe(1);
    expect(calls.released).toHaveLength(1);
  });

  it("keeps an image that wasn't stopped, until it's closed", async () => {
    const image = await openImage(new File(["x"], "a.png", { type: "image/png" }));
    expect(image).toMatchObject({ width: 4, height: 2, format: "png" });
    expect(calls.released).toEqual([]);
    image.close();
    expect(calls.closed).toBe(1);
    expect(calls.released).toEqual([image.id]);
  });
});
