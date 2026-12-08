import { readFile } from "node:fs/promises";
import { expect, expectSdkAssets, test } from "@editor-apps/build-config/playwright";
import { fontLaunchEnv } from "@hussmartinez/sdk-config/testing/fonts";
import type { Page } from "@playwright/test";
import {
  decodePng,
  encodePng,
  imageInfo,
  jpegMarkers,
  paint,
  pixelAt,
  pngChunks,
  pngText,
  webpChunks,
  withExif,
} from "./images.ts";

// Firefox saves a WebP and then opens it in a tab, which Playwright doesn't
// report as a download: here, it only saves it. The launch's environment
// is the configuration's own.
test.use({
  launchOptions: {
    env: fontLaunchEnv(),
    firefoxUserPrefs: { "browser.download.viewableInternally.enabledTypes": "" },
  },
});

// Each image tool, end to end, on the build under production's policy, on
// images written by the tests (images.ts). Each reads what was downloaded:
// its format and size from its headers, and for PNGs its pixels. The
// `problems` fixture fails a test on a console error, a policy violation,
// a failed response or a request to another origin.

/** Opens a tool's page once its tool has hydrated and can answer. */
async function openTool(page: Page, slug: string): Promise<void> {
  await page.goto(`/tools/${slug}/`);
  await expect(page.locator("#app-tool-root")).toHaveAttribute("data-hydrated", "");
}

/** 160 × 100, every pixel its own colour, with a pure red block, the secret, at 40, 30, 40 × 30. */
const SECRET = { x: 40, y: 30, width: 40, height: 30 } as const;
const isSecret = (x: number, y: number) =>
  x >= SECRET.x && x < SECRET.x + SECRET.width && y >= SECRET.y && y < SECRET.y + SECRET.height;
const SOURCE = paint(160, 100, (x, y) =>
  isSecret(x, y) ? [255, 0, 0, 255] : [x, y * 2, 128, 255],
);

function imageFile(name: string, mimeType: string, buffer: Buffer) {
  return { name, mimeType, buffer };
}

/** The source as a PNG, carrying a text comment. */
const SOURCE_PNG = encodePng(SOURCE, [pngText("Comment", "taken at home")]);

/** A JPEG of a gradient, written by the browser's own encoder, with EXIF added: a camera and a place. */
async function photoWithExif(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(240, 160);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D context.");
    const gradient = context.createLinearGradient(0, 0, 240, 160);
    gradient.addColorStop(0, "#1e6091");
    gradient.addColorStop(1, "#f4a261");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 240, 160);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return withExif(Buffer.from(bytes), "TestCam", [51, 30, 0]);
}

/** Presses the tool's button, then its download link, and reads what was saved. */
async function madeImage(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  return savedImage(page);
}

async function savedImage(page: Page) {
  const link = page.getByRole("link", { name: /^Download / });
  await expect(link).toBeVisible({ timeout: 30_000 });
  const saving = page.waitForEvent("download");
  await link.click();
  const saved = await saving;
  const bytes = await readFile(await saved.path());
  return { name: saved.suggestedFilename(), bytes, ...imageInfo(bytes) };
}

/** Types a value into a number field, and commits it by leaving the field. */
async function typeNumber(page: Page, label: string, value: number): Promise<void> {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(String(value));
  await field.press("Tab");
}

/** Drags across the image's preview, between two points in the image's pixels. */
async function dragAcross(
  page: Page,
  from: readonly [number, number],
  to: readonly [number, number],
): Promise<void> {
  const stage = page.getByRole("img", { name: /^The image/ });
  const box = await stage.boundingBox();
  if (!box) throw new Error("The image isn't shown.");
  const at = ([x, y]: readonly [number, number]) =>
    [box.x + (x / SOURCE.width) * box.width, box.y + (y / SOURCE.height) * box.height] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), { steps: 4 });
  await page.mouse.move(...at(to), { steps: 4 });
  await page.mouse.up();
}

/** Whether two colours match, within a step of rounding. */
function near(a: readonly number[], b: readonly number[]): boolean {
  return a.every((value, index) => Math.abs(value - (b[index] ?? 0)) <= 1);
}

test.describe("Image Converter", () => {
  test("compresses a photo to JPEG without its location or camera, with the SDK's worker from this origin", async ({
    page,
    problems,
  }) => {
    await openTool(page, "image-converter");
    const photo = await photoWithExif(page);
    expect(photo.includes("TestCam")).toBe(true);
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("<b>holiday</b>.jpg", "image/jpeg", photo));
    // The name is text, never markup.
    await expect(page.getByText("<b>holiday</b>.jpg")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#app-tool-root b")).toHaveCount(0);
    await expect(
      page.getByText(/records where it was taken and the camera's details/),
    ).toBeVisible();

    await page.getByRole("slider", { name: "Quality" }).fill("40");
    const out = await madeImage(page, "Convert image");
    // WebKit saves spaces in a name as underscores.
    expect(out.name).toMatch(/^b[ _]holiday[ _]b-converted\.jpg$/);
    expect(out).toMatchObject({ format: "jpeg", width: 240, height: 160 });
    expect(jpegMarkers(out.bytes)).not.toContain(0xffe1);
    expect(out.bytes.includes("Exif")).toBe(false);
    expect(out.bytes.includes("TestCam")).toBe(false);
    await expect(page.getByRole("status").first()).toContainText("Done: 240 × 160 pixels, JPEG");
    await expect(page.getByRole("img", { name: "The new image" })).toBeVisible();
    // The Download button's label shows: the site's link colour isn't its text's.
    const [text, background] = await page
      .getByRole("link", { name: /^Download / })
      .evaluate((link) => [getComputedStyle(link).color, getComputedStyle(link).backgroundColor]);
    expect(text).not.toBe(background);
    expectSdkAssets(problems, page, "@hussmartinez/image-sdk");
  });

  test("converts to PNG, keeping every pixel and leaving the file's text out", async ({ page }) => {
    await openTool(page, "image-converter");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("pattern.png", "image/png", SOURCE_PNG));
    await page.getByRole("radio", { name: "PNG" }).click();
    const out = await madeImage(page, "Convert image");
    expect(out).toMatchObject({
      name: "pattern-converted.png",
      format: "png",
      width: 160,
      height: 100,
    });
    expect(
      pngChunks(out.bytes).filter((type) => /^(tEXt|iTXt|zTXt|eXIf|tIME)$/.test(type)),
    ).toEqual([]);
    const pixels = decodePng(out.bytes);
    for (const [x, y] of [
      [0, 0],
      [159, 99],
      [45, 35],
      [100, 70],
    ] as const) {
      expect(near(pixelAt(pixels, x, y), pixelAt(SOURCE, x, y)), `${x}, ${y}`).toBe(true);
    }
  });

  test("says when a file isn't an image", async ({ page }) => {
    await openTool(page, "image-converter");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("fake.png", "image/png", Buffer.from("hello, not an image")));
    await expect(page.getByRole("alert")).not.toBeEmpty({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: /^Download / })).toHaveCount(0);
  });
});

test.describe("Image Converter, to WebP", () => {
  test("writes WebP where the browser can, and says so where it can't", async ({ page }) => {
    await openTool(page, "image-converter");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("pattern.png", "image/png", SOURCE_PNG));
    await page.getByRole("radio", { name: "WebP" }).click();
    await page.getByRole("button", { name: "Convert image" }).click();
    const alert = page.getByRole("alert");
    await expect(alert.or(page.getByRole("link", { name: /^Download / }))).toBeVisible({
      timeout: 30_000,
    });
    if (await alert.isVisible()) {
      // Safari's canvas has no WebP encoder; the engines tested here may.
      await expect(alert).toHaveText(
        "This browser can't write WebP. Choose JPEG or PNG, or use another browser.",
      );
      return;
    }
    const out = await savedImage(page);
    expect(out).toMatchObject({
      name: "pattern-converted.webp",
      format: "webp",
      width: 160,
      height: 100,
    });
    expect(webpChunks(out.bytes).filter((type) => type === "EXIF" || type === "XMP ")).toEqual([]);
  });
});

test.describe("Image Resizer", () => {
  test("makes an image narrower, keeping its proportions", async ({ page }) => {
    await openTool(page, "image-resizer");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("pattern.png", "image/png", SOURCE_PNG));
    await typeNumber(page, "Width, in pixels", 80);
    await expect(page.getByText("New size: 80 × 50 pixels.")).toBeVisible();
    const out = await madeImage(page, "Resize image");
    expect(out).toMatchObject({ name: "pattern-80x50.png", format: "png", width: 80, height: 50 });
  });

  test("scales a JPEG by a percentage, and keeps it a JPEG", async ({ page }) => {
    await openTool(page, "image-resizer");
    const photo = await photoWithExif(page);
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("photo.jpg", "image/jpeg", photo));
    await page.getByRole("radio", { name: "Percentage" }).click();
    await typeNumber(page, "Percentage of the original size", 25);
    const out = await madeImage(page, "Resize image");
    expect(out).toMatchObject({ name: "photo-60x40.jpg", format: "jpeg", width: 60, height: 40 });
    expect(out.bytes.includes("TestCam")).toBe(false);
  });
});

test.describe("Crop Image", () => {
  test("crops to an area typed in pixels, with the keyboard alone", async ({ page }) => {
    await openTool(page, "crop-image");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("pattern.png", "image/png", SOURCE_PNG));
    await typeNumber(page, "Left", 20);
    await typeNumber(page, "Top", 10);
    await typeNumber(page, "Width", 50);
    await typeNumber(page, "Height", 40);
    await expect(page.getByRole("img", { name: /^The image/ })).toHaveAccessibleName(
      "The image, with the area to keep marked: 50 × 40 pixels, 20 from the left and 10 from the top.",
    );
    await page.getByRole("button", { name: "Crop image" }).focus();
    await page.keyboard.press("Enter");
    const out = await savedImage(page);
    expect(out).toMatchObject({
      name: "pattern-cropped.png",
      format: "png",
      width: 50,
      height: 40,
    });
    const pixels = decodePng(out.bytes);
    for (let y = 0; y < 40; y += 1) {
      for (let x = 0; x < 50; x += 1) {
        expect(near(pixelAt(pixels, x, y), pixelAt(SOURCE, x + 20, y + 10)), `${x}, ${y}`).toBe(
          true,
        );
      }
    }
  });

  test("crops to an area dragged across the image", async ({ page }) => {
    await openTool(page, "crop-image");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("pattern.png", "image/png", SOURCE_PNG));
    await dragAcross(page, [10, 10], [90, 60]);
    await expect(page.getByLabel("Width", { exact: true })).not.toHaveValue("160");
    const width = Number(await page.getByLabel("Width", { exact: true }).inputValue());
    const height = Number(await page.getByLabel("Height", { exact: true }).inputValue());
    expect(Math.abs(width - 80)).toBeLessThanOrEqual(2);
    expect(Math.abs(height - 50)).toBeLessThanOrEqual(2);
    const out = await madeImage(page, "Crop image");
    expect(out).toMatchObject({ format: "png", width, height });
  });
});

test.describe("Redact Image", () => {
  test("covers the areas marked, so the pixels beneath are gone from the file", async ({
    page,
  }) => {
    await openTool(page, "redact-image");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("scan.png", "image/png", SOURCE_PNG));
    // One area by pointer, over the secret and a little around it.
    await dragAcross(
      page,
      [SECRET.x - 2, SECRET.y - 2],
      [SECRET.x + SECRET.width + 2, SECRET.y + SECRET.height + 2],
    );
    // One by keyboard.
    await typeNumber(page, "Left", 100);
    await typeNumber(page, "Top", 10);
    await typeNumber(page, "Width", 20);
    await typeNumber(page, "Height", 20);
    await page.getByRole("button", { name: "Add this area" }).click();
    const areas = page.getByRole("list", { name: "Areas to cover" }).getByRole("listitem");
    await expect(areas).toHaveCount(2);
    await expect(areas.nth(1)).toContainText(
      "20 × 20 pixels, 100 from the left and 10 from the top",
    );

    const covered = await Promise.all(
      (await areas.allTextContents()).map((text) => {
        const [, width, height, x, y] = (
          /([\d,]+) × ([\d,]+) pixels, ([\d,]+) from the left and ([\d,]+) from the top/.exec(
            text,
          ) ?? []
        ).map((part) => Number(part?.replaceAll(",", "")));
        return { x: x ?? 0, y: y ?? 0, width: width ?? 0, height: height ?? 0 };
      }),
    );
    const isCovered = (x: number, y: number) =>
      covered.some(
        (area) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height,
      );

    const out = await madeImage(page, "Redact image");
    expect(out).toMatchObject({
      name: "scan-redacted.png",
      format: "png",
      width: 160,
      height: 100,
    });
    const pixels = decodePng(out.bytes);
    const wrong: string[] = [];
    let secretLeft = 0;
    for (let y = 0; y < SOURCE.height; y += 1) {
      for (let x = 0; x < SOURCE.width; x += 1) {
        const colour = pixelAt(pixels, x, y);
        if (isSecret(x, y) && !isCovered(x, y)) wrong.push(`the secret at ${x}, ${y} isn't marked`);
        if (isCovered(x, y) && colour.join() !== "0,0,0,255") {
          wrong.push(`covered ${x}, ${y} is ${colour.join()}`);
        }
        if (!isCovered(x, y) && !near(colour, pixelAt(SOURCE, x, y))) {
          wrong.push(`uncovered ${x}, ${y} changed to ${colour.join()}`);
        }
        if (colour[0] > 200 && colour[1] < 50 && colour[2] < 50) secretLeft += 1;
      }
    }
    expect(wrong.slice(0, 10), "pixels").toEqual([]);
    expect(secretLeft, "red pixels of the secret left in the file").toBe(0);
    expect(pngChunks(out.bytes)).not.toContain("tEXt");
  });

  test("removes an area before redacting, and needs one to redact", async ({ page }) => {
    await openTool(page, "redact-image");
    await page
      .locator('input[type="file"]')
      .setInputFiles(imageFile("scan.png", "image/png", SOURCE_PNG));
    await expect(page.getByRole("button", { name: "Redact image" })).toBeDisabled({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "Add this area" }).click();
    await page.getByRole("button", { name: "Remove area 1" }).click();
    await expect(page.getByRole("list", { name: "Areas to cover" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Redact image" })).toBeDisabled();
  });

  test("reflows at 320 pixels wide with an image chosen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const slug of ["redact-image", "crop-image"]) {
      await openTool(page, slug);
      await page
        .locator('input[type="file"]')
        .setInputFiles(
          imageFile("wide.png", "image/png", encodePng(paint(1200, 300, () => [9, 9, 9, 255]))),
        );
      await expect(page.getByRole("img", { name: /^The image/ })).toBeVisible({ timeout: 30_000 });
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, slug).toBeLessThanOrEqual(320);
    }
  });
});
