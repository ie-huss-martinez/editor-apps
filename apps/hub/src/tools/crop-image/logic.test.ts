import { createImageReducer, createPlan } from "@hussmartinez/image-sdk";
import { describe, expect, it } from "vitest";
import { cropCommands, croppedName } from "./logic.ts";

const IMAGE = { width: 400, height: 200 };
const reduce = createImageReducer(() => IMAGE);

describe("cropCommands", () => {
  it("crops to the region, as the SDK's reducer accepts it", () => {
    const region = { x: 10, y: 20, width: 30, height: 40 };
    const [command] = cropCommands(region, IMAGE);
    if (!command) throw new Error("No command.");
    expect(reduce(createPlan("a"), command).state.base.crop).toEqual(region);
  });

  it("leaves the whole image uncropped", () => {
    expect(cropCommands({ x: 0, y: 0, ...IMAGE }, IMAGE)).toEqual([]);
  });
});

describe("croppedName", () => {
  it("names the crop in the format it's written in", () => {
    expect(croppedName("photo.jpeg", "jpeg")).toBe("photo-cropped.jpg");
  });
});
