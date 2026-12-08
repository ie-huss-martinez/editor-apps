import { createImageReducer, createPlan, outputSize } from "@hussmartinez/image-sdk";
import { describe, expect, it } from "vitest";
import { type ResizeRequest, resizeCommands, resizedName, resizeOutput } from "./logic.ts";

const IMAGE = { width: 1200, height: 800 };
const ASKED: ResizeRequest = { by: "width", width: 1200, height: 800, percent: 50 };
const reduce = createImageReducer(() => IMAGE);

describe("resizeOutput", () => {
  const cases: ResizeRequest[] = [
    { ...ASKED, by: "width", width: 600 },
    { ...ASKED, by: "width", width: 333 },
    { ...ASKED, by: "height", height: 100 },
    { ...ASKED, by: "height", height: 799 },
    { ...ASKED, by: "box", width: 500, height: 500 },
    { ...ASKED, by: "box", width: 2000, height: 100 },
    { ...ASKED, by: "box", width: 5000, height: 5000 },
    { ...ASKED, by: "percent", percent: 1 },
    { ...ASKED, by: "percent", percent: 37.5 },
    { ...ASKED, by: "percent", percent: 100 },
  ];

  for (const request of cases) {
    it(`gives the size the SDK exports for ${JSON.stringify(request)}`, () => {
      const resize = resizeOutput(request, IMAGE);
      if (!resize.ok) throw new Error(resize.error);
      const [command] = resizeCommands(resize.output);
      if (!command) throw new Error("No command.");
      const plan = reduce(createPlan("a"), command).state;
      expect(resize.size).toEqual(outputSize(plan.output, IMAGE));
    });
  }

  it("keeps the proportions when given a width or a height", () => {
    expect(resizeOutput({ ...ASKED, width: 600 }, IMAGE)).toMatchObject({
      size: { width: 600, height: 400 },
    });
    expect(resizeOutput({ ...ASKED, by: "height", height: 200 }, IMAGE)).toMatchObject({
      size: { width: 300, height: 200 },
    });
  });

  it("refuses to make the image larger, or a size that isn't whole pixels", () => {
    expect(resizeOutput({ ...ASKED, width: 1201 }, IMAGE)).toEqual({
      ok: false,
      error: "This image is 1,200 pixels wide, and this tool doesn't make images larger.",
    });
    expect(resizeOutput({ ...ASKED, by: "height", height: 801 }, IMAGE)).toMatchObject({
      ok: false,
    });
    expect(resizeOutput({ ...ASKED, width: 0 }, IMAGE)).toMatchObject({ ok: false });
    expect(resizeOutput({ ...ASKED, width: 10.5 }, IMAGE)).toMatchObject({ ok: false });
    expect(resizeOutput({ ...ASKED, by: "percent", percent: 0 }, IMAGE)).toMatchObject({
      ok: false,
    });
    expect(resizeOutput({ ...ASKED, by: "percent", percent: 101 }, IMAGE)).toMatchObject({
      ok: false,
    });
  });
});

describe("resizedName", () => {
  it("names the new size", () => {
    expect(resizedName("photo.jpg", { width: 600, height: 400 }, "jpeg")).toBe("photo-600x400.jpg");
  });
});
