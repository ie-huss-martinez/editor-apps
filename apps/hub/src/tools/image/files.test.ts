import { describe, expect, it } from "vitest";
import {
  bytesText,
  changeText,
  imageOutputName,
  keptType,
  metadataText,
  sizeText,
} from "./files.ts";

const NONE = { location: false, camera: false, timestamps: false, thumbnail: false, other: false };

describe("keptType", () => {
  it("keeps JPEG and WebP, and writes PNG for anything else", () => {
    expect(keptType("jpeg")).toBe("jpeg");
    expect(keptType("webp")).toBe("webp");
    expect(keptType("png")).toBe("png");
    expect(keptType("gif")).toBe("png");
    expect(keptType("heif")).toBe("png");
    expect(keptType("bmp")).toBe("png");
  });
});

describe("imageOutputName", () => {
  it("swaps the extension for the new format's, after the suffix", () => {
    expect(imageOutputName("Photo.JPEG", "cropped", "jpeg")).toBe("Photo-cropped.jpg");
    expect(imageOutputName("scan.heic", "converted", "webp")).toBe("scan-converted.webp");
    expect(imageOutputName("no-extension", "x", "png")).toBe("no-extension-x.png");
  });

  it("drops paths, reserved, control and bidirectional characters, and leading dots", () => {
    const rtlOverride = String.fromCharCode(0x202e);
    expect(imageOutputName(`../a/b\\c${rtlOverride}gpj.exe.png`, "x", "png")).toBe(
      "a b c gpj.exe-x.png",
    );
    expect(imageOutputName(`<b>x</b>.png`, "x", "png")).toBe("b x b-x.png");
  });

  it("names an image that has no usable name", () => {
    expect(imageOutputName(".png", "x", "png")).toBe("image-x.png");
    expect(imageOutputName("///", "x", "jpeg")).toBe("image-x.jpg");
  });
});

describe("sizes", () => {
  it("reads dimensions and bytes as a person would", () => {
    expect(sizeText(1200, 800)).toBe("1,200 × 800 pixels");
    expect(bytesText(1)).toBe("1 byte");
    expect(bytesText(820)).toBe("820 bytes");
    expect(bytesText(245_300)).toBe("245 KB");
    expect(bytesText(1_250_000)).toBe("1.3 MB");
  });

  it("compares a new file's size with the original's", () => {
    expect(changeText(1000, 380)).toBe("62% smaller than the original");
    expect(changeText(1000, 1120)).toBe("12% larger than the original");
    expect(changeText(1000, 1001)).toBe("about the same size as the original");
    expect(changeText(0, 10)).toBe("about the same size as the original");
  });
});

describe("metadataText", () => {
  it("says nothing for a file that records nothing", () => {
    expect(metadataText(NONE)).toBeUndefined();
  });

  it("lists what the file records", () => {
    expect(metadataText({ ...NONE, location: true })).toBe(
      "This file records where it was taken. The new image leaves all of that out.",
    );
    expect(metadataText({ ...NONE, location: true, camera: true })).toBe(
      "This file records where it was taken and the camera's details. The new image leaves all of that out.",
    );
    expect(metadataText({ ...NONE, location: true, camera: true, timestamps: true })).toBe(
      "This file records where it was taken, the camera's details, and when it was taken. The new image leaves all of that out.",
    );
  });
});
