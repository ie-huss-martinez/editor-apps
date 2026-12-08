import { describe, expect, it } from "vitest";
import {
  fitRegion,
  isWholeImage,
  regionBetween,
  regionText,
  toImagePoint,
  wholeImage,
} from "./region.ts";

const IMAGE = { width: 400, height: 200 };

describe("toImagePoint", () => {
  const box = { left: 10, top: 20, width: 200, height: 100 };

  it("maps a point on the shown image to the image's pixels", () => {
    expect(toImagePoint(110, 70, box, IMAGE)).toEqual({ x: 200, y: 100 });
  });

  it("keeps a point outside the image on its edge", () => {
    expect(toImagePoint(0, 500, box, IMAGE)).toEqual({ x: 0, y: 200 });
  });
});

describe("regionBetween", () => {
  it("makes the same region whichever way the drag went", () => {
    const region = { x: 10, y: 20, width: 30, height: 40 };
    expect(regionBetween({ x: 10, y: 20 }, { x: 40, y: 60 }, IMAGE)).toEqual(region);
    expect(regionBetween({ x: 40, y: 60 }, { x: 10, y: 20 }, IMAGE)).toEqual(region);
  });

  it("rounds outward, so it covers every pixel the drag touched", () => {
    expect(regionBetween({ x: 10.6, y: 20.2 }, { x: 39.1, y: 59.9 }, IMAGE)).toEqual({
      x: 10,
      y: 20,
      width: 30,
      height: 40,
    });
  });

  it("keeps the region inside the image, and has none for an empty drag", () => {
    expect(regionBetween({ x: -50, y: -5 }, { x: 900, y: 900 }, IMAGE)).toEqual(wholeImage(IMAGE));
    expect(regionBetween({ x: 5, y: 5 }, { x: 5, y: 50 }, IMAGE)).toBeUndefined();
  });
});

describe("fitRegion", () => {
  it("keeps what was typed inside the image, in whole pixels, at least 1 × 1", () => {
    expect(fitRegion({ x: 390, y: -4, width: 50, height: 0 }, IMAGE)).toEqual({
      x: 390,
      y: 0,
      width: 10,
      height: 1,
    });
    expect(fitRegion({ x: 999, y: 10.4, width: 3.6, height: 999 }, IMAGE)).toEqual({
      x: 399,
      y: 10,
      width: 1,
      height: 190,
    });
    expect(fitRegion({ x: Number.NaN, y: 0, width: 5, height: 5 }, IMAGE).x).toBe(0);
  });
});

describe("isWholeImage and regionText", () => {
  it("tells the whole image from part of it", () => {
    expect(isWholeImage(wholeImage(IMAGE), IMAGE)).toBe(true);
    expect(isWholeImage({ x: 0, y: 0, width: 399, height: 200 }, IMAGE)).toBe(false);
  });

  it("describes a region in words", () => {
    expect(regionText({ x: 10, y: 1200, width: 2000, height: 100 })).toBe(
      "2,000 × 100 pixels, 10 from the left and 1,200 from the top",
    );
  });
});
