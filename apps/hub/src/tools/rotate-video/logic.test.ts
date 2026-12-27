import { IDENTITY_TRANSFORM } from "@hussmartinez/video-sdk";
import { describe, expect, it } from "vitest";
import { rotateCommands, rotatedName, rotationOf, TURNS, turnedSize } from "./logic.ts";

const OUTPUT = {
  width: 320,
  height: 180,
  frameRate: { num: 30, den: 1 },
  sampleRate: 48_000,
  channels: 2,
};

describe("rotateCommands", () => {
  it("turns a quarter, swapping the output's width and height so nothing is letterboxed", () => {
    expect(rotateCommands("clip-1", IDENTITY_TRANSFORM, OUTPUT, "90")).toEqual([
      { type: "video.setOutput", output: { ...OUTPUT, width: 180, height: 320 } },
      {
        type: "video.setTransform",
        keys: ["clip-1"],
        transform: { ...IDENTITY_TRANSFORM, rotation: 90 },
      },
    ]);
  });

  it("turns a half without changing the output", () => {
    expect(rotateCommands("clip-1", IDENTITY_TRANSFORM, OUTPUT, "180")).toEqual([
      {
        type: "video.setTransform",
        keys: ["clip-1"],
        transform: { ...IDENTITY_TRANSFORM, rotation: 180 },
      },
    ]);
  });

  it("adds to the clip's own rotation, keeping its crop and fit", () => {
    const transform = {
      rotation: 270,
      crop: { x: 0, y: 0, width: 8, height: 8 },
      fit: "cover",
    } as const;
    expect(rotateCommands("k", transform, OUTPUT, "180")).toHaveLength(1);
    expect(rotateCommands("k", transform, OUTPUT, "180")[0]).toMatchObject({
      transform: { rotation: 90, crop: transform.crop, fit: "cover" },
    });
    expect(rotateCommands("k", transform, OUTPUT, "270")[1]).toMatchObject({
      transform: { rotation: 180 },
    });
  });
});

describe("the turns", () => {
  it("read as clockwise quarter turns", () => {
    expect(TURNS.map(({ value }) => rotationOf(value))).toEqual([90, 180, 270]);
    expect(turnedSize({ width: 320, height: 180 }, "270")).toEqual({ width: 180, height: 320 });
    expect(turnedSize({ width: 320, height: 180 }, "180")).toEqual({ width: 320, height: 180 });
  });

  it("names the new video after the old", () => {
    expect(rotatedName("phone clip.mov", "mp4")).toBe("phone clip-rotated.mp4");
  });
});
