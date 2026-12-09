import { createImageReducer, createPlan } from "@hussmartinez/image-sdk";
import { describe, expect, it } from "vitest";
import { COVER_COLOUR, redactCommands, redactedName, startingRegion } from "./logic.ts";

const IMAGE = { width: 400, height: 200 };
const reduce = createImageReducer(() => IMAGE);

describe("redactCommands", () => {
  it("covers each region with solid black, as the SDK's reducer accepts it", () => {
    const regions = [
      { x: 10, y: 20, width: 30, height: 40 },
      { x: 100, y: 0, width: 300, height: 200 },
    ];
    const [command] = redactCommands(regions);
    if (!command) throw new Error("No command.");
    const { redactions } = reduce(createPlan("a"), command).state;
    expect(redactions).toEqual(
      regions.map((region, index) => ({
        key: `cover-${index + 1}`,
        mode: "solid",
        colour: COVER_COLOUR,
        ...region,
      })),
    );
    // Only a solid fill replaces what it covers: pixelate keeps an average of it.
    expect(COVER_COLOUR).toBe("#000000");
  });

  it("makes no edit for no region", () => {
    expect(redactCommands([])).toEqual([]);
  });
});

describe("startingRegion and redactedName", () => {
  it("starts in the top left corner, inside a small image", () => {
    expect(startingRegion(IMAGE)).toEqual({ x: 0, y: 0, width: 100, height: 100 });
    expect(startingRegion({ width: 40, height: 60 })).toEqual({
      x: 0,
      y: 0,
      width: 40,
      height: 60,
    });
  });

  it("names the redacted image", () => {
    expect(redactedName("scan.png", "png")).toBe("scan-redacted.png");
  });
});
