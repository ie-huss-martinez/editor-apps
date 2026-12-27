import { describe, expect, it } from "vitest";
import { convertedName, convertFormat, DEFAULT_QUALITY, hasQuality } from "./logic.ts";

describe("convertFormat", () => {
  it("gives the lossy formats their quality, from 0.01 to 1", () => {
    expect(convertFormat("jpeg", 80)).toEqual({ type: "jpeg", quality: 0.8 });
    expect(convertFormat("webp", 100)).toEqual({ type: "webp", quality: 1 });
    expect(convertFormat("jpeg", 0)).toEqual({ type: "jpeg", quality: 0.01 });
    expect(convertFormat("jpeg", 250)).toEqual({ type: "jpeg", quality: 1 });
    expect(convertFormat("webp", Number.NaN)).toEqual({
      type: "webp",
      quality: DEFAULT_QUALITY / 100,
    });
  });

  it("gives PNG no quality, since it loses nothing", () => {
    expect(convertFormat("png", 10)).toEqual({ type: "png" });
    expect(hasQuality("png")).toBe(false);
    expect(hasQuality("jpeg")).toBe(true);
  });
});

describe("convertedName", () => {
  it("names the copy in its new format", () => {
    expect(convertedName("IMG_0001.HEIC", "jpeg")).toBe("IMG_0001-converted.jpg");
  });
});
