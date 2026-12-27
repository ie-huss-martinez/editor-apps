import { readFile } from "node:fs/promises";
import { expect, expectSdkAssets, test } from "@editor-apps/build-config/playwright";
import type { Page } from "@playwright/test";
import { coloursAt, inspectVideo } from "./video.ts";

// Each video tool, end to end, on the build under production's policy, on
// videos FFmpeg made of solid colours and tones (make-fixtures.sh). Each
// reads the file it downloaded: its tracks, size and frames from the
// container, and its colours at chosen times, decoded in Chromium. The
// `problems` fixture fails a test on a console error, a policy violation,
// a failed response or a request to another origin.
//
// Every engine here decodes VP8, H.264, Opus and AAC, and encodes H.264,
// VP9 and Opus; only WebKit encodes AAC (video-sdk's docs/capabilities.md,
// for the pinned image). So an MP4 carries AAC sound from WebKit, and Opus
// from Chromium and Firefox, and the page says which.

test.describe.configure({ timeout: 120_000 });

const MP4_SOUND = { chromium: "Opus", firefox: "Opus", webkit: "mp4a" } as const;
const SUPPORT_LINE = {
  chromium: /^In this browser: MP4 with Opus sound, as it has no AAC encoder, or WebM\./,
  firefox: /^In this browser: MP4 with Opus sound, as it has no AAC encoder, or WebM\./,
  webkit: /^In this browser: MP4, with AAC sound, or WebM\.$/,
} as const;

/** A fixture, by name, as a file to choose. */
async function fixture(file: string, name = file) {
  const mimeType = file.endsWith(".mp4") ? "video/mp4" : "video/webm";
  return { name, mimeType, buffer: await readFile(new URL(`./fixtures/${file}`, import.meta.url)) };
}

/** Opens a tool's page once its tool has hydrated and can answer. */
async function openTool(page: Page, slug: string): Promise<void> {
  await page.goto(`/tools/${slug}/`);
  await expect(page.locator("#app-tool-root")).toHaveAttribute("data-hydrated", "");
}

/** Waits for the download link, saves the file, and reads it. */
async function savedVideo(page: Page) {
  const link = page.getByRole("link", { name: /^Download / });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const saving = page.waitForEvent("download");
  await link.click();
  const saved = await saving;
  // Kept with the test's results, to look at when a test fails.
  await saved.saveAs(test.info().outputPath(saved.suggestedFilename()));
  const bytes = await readFile(await saved.path());
  const contents = inspectVideo(bytes);
  const type = contents.container === "mp4" ? "video/mp4" : "video/webm";
  return { name: saved.suggestedFilename(), bytes, type, ...contents } as const;
}

/** Types into a field, found by its visible label, replacing what's there, from the keyboard. */
async function typeInto(page: Page, label: string, text: string): Promise<void> {
  const field = page.getByLabel(label, { exact: true });
  await field.focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(text);
}

/** Chooses files from the keyboard: Enter on the drop zone's button, then the browser's chooser. */
async function chooseByKeyboard(
  page: Page,
  button: string,
  files: Parameters<Page["setInputFiles"]>[1],
) {
  await page.getByRole("button", { name: button, exact: true }).focus();
  const choosing = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await choosing).setFiles(files);
}

const TOO_SHORT =
  "This video is shorter than one second. These tools can't yet tell the frame rate of so short a video, so they don't open it.";

/** Presses a button from the keyboard. */
async function press(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).focus();
  await page.keyboard.press("Enter");
}

test.describe("Trim Video", () => {
  test("keeps the part between the times typed, with the SDK's workers from this origin", async ({
    page,
    problems,
    browserName,
  }) => {
    await openTool(page, "trim-video");
    await page
      .locator('input[type="file"]')
      .setInputFiles(await fixture("marks.webm", "<b>clip</b>.webm"));
    // The name is text, never markup.
    await expect(page.getByText("<b>clip</b>.webm")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#app-tool-root b")).toHaveCount(0);
    await expect(page.getByText("0:03.00, 320 × 180, 30 fps, VP8, Opus")).toBeVisible();
    await expect(page.locator("[data-browser-support]")).toHaveText(SUPPORT_LINE[browserName]);
    // Each time has a label on screen, which names its field.
    await expect(page.locator("label", { hasText: /^Start$/ })).toBeVisible();
    await expect(page.getByLabel("End", { exact: true })).toHaveValue("0:03.000");

    await typeInto(page, "Start", "0:01");
    await typeInto(page, "End", "2.5");
    await press(page, "Trim video");
    const out = await savedVideo(page);
    // WebKit saves spaces in a name as underscores.
    expect(out.name).toMatch(/^b[ _]clip[ _]b-trimmed\.mp4$/);
    expect(out.container).toBe("mp4");
    // A second and a half at 30 frames a second, with the sound.
    expect(out.video).toMatchObject({ width: 320, height: 180, frames: 45 });
    expect(out.tracks.find(({ kind }) => kind === "audio")?.codec).toBe(MP4_SOUND[browserName]);
    // It starts on the second second's lime, and ends in the third's blue.
    expect(
      await coloursAt(out.bytes, out.type, [
        { seconds: 0.1, x: 80, y: 90 },
        { seconds: 1.2, x: 80, y: 90 },
        { seconds: 0.5, x: 240, y: 90 },
      ]),
    ).toEqual(["lime", "blue", "white"]);
    await expect(page.getByRole("status")).toContainText("Done: 1.5 seconds of MP4");
    expectSdkAssets(problems, page, "@hussmartinez/video-sdk");
  });

  test("explains a time that doesn't read, or is past the end", async ({ page }) => {
    await openTool(page, "trim-video");
    await page.locator('input[type="file"]').setInputFiles(await fixture("marks.webm"));
    await expect(page.getByLabel("End", { exact: true })).toHaveValue("0:03.000", {
      timeout: 30_000,
    });
    await typeInto(page, "End", "3.001");
    await press(page, "Trim video");
    await expect(page.getByRole("alert")).toHaveText(
      "The end is after the video's end, at 0:03.000.",
    );
    await typeInto(page, "Start", "soon");
    await press(page, "Trim video");
    await expect(page.getByRole("alert")).toContainText("The start doesn't read as a time.");
    await expect(page.getByRole("link", { name: /^Download / })).toHaveCount(0);
  });

  test("keeps focus on the chooser once a video is read, and refuses one under a second", async ({
    page,
  }) => {
    await openTool(page, "trim-video");
    const choose = page.getByRole("button", { name: "Choose a video" });
    await chooseByKeyboard(page, "Choose a video", await fixture("marks.webm"));
    await expect(page.getByLabel("End", { exact: true })).toHaveValue("0:03.000", {
      timeout: 30_000,
    });
    // Cancel had focus while it was read, and is gone: focus is back where it began.
    await expect(choose).toBeFocused();

    // video-sdk 0.11.1 would read half a second at 30 fps as 15 fps, and drop frames.
    await chooseByKeyboard(page, "Choose a video", await fixture("short.webm"));
    await expect(page.getByRole("alert")).toHaveText(TOO_SHORT, { timeout: 30_000 });
    await expect(page.getByRole("alert")).toBeFocused();
    await expect(page.getByLabel("Start", { exact: true })).toHaveCount(0);
  });

  test("says when a file isn't a video", async ({ page }) => {
    await openTool(page, "trim-video");
    await page.locator('input[type="file"]').setInputFiles({
      name: "fake.mp4",
      mimeType: "video/mp4",
      buffer: Buffer.from("hello, not a video"),
    });
    await expect(page.getByRole("alert")).not.toBeEmpty({ timeout: 30_000 });
    await expect(page.getByLabel("Start", { exact: true })).toHaveCount(0);
  });

  test("holds every setting while the video is made, and stops it on Cancel or removal", async ({
    page,
  }) => {
    await openTool(page, "trim-video");
    // Two minutes: long enough to act while it's being made.
    await page.locator('input[type="file"]').setInputFiles(await fixture("long.mp4"));
    await expect(page.getByLabel("End", { exact: true })).toHaveValue("2:00.000", {
      timeout: 30_000,
    });
    await press(page, "Trim video");
    await expect(page.getByRole("status")).toHaveText("Making the new video…");
    // The button pressed is disabled, so focus moves to Cancel.
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect(page.getByLabel("Start", { exact: true })).toBeDisabled();
    await expect(page.getByLabel("End", { exact: true })).toBeDisabled();
    for (const name of ["MP4", "WebM", "Smaller file", "Balanced", "Higher quality"]) {
      await expect(page.getByRole("radio", { name })).toBeDisabled();
    }
    await expect(page.getByRole("button", { name: "Trim video" })).toBeDisabled();

    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Stopped.");
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    // Cancel is gone, so focus goes to the drop zone's button.
    await expect(page.getByRole("button", { name: "Choose a video" })).toBeFocused();
    await expect(page.getByLabel("Start", { exact: true })).toBeEnabled();

    // Removing the video while it's being made stops that too, and nothing arrives later.
    await press(page, "Trim video");
    await expect(page.getByRole("status")).toHaveText("Making the new video…");
    await press(page, "Remove the video");
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await expect(page.getByLabel("Start", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Choose a video" })).toBeFocused();
    await page.waitForTimeout(2_000);
    await expect(page.getByRole("link", { name: /^Download / })).toHaveCount(0);
    await expect(page.getByRole("status")).toBeEmpty();
  });
});

test.describe("Join Video", () => {
  test("joins videos of different containers, codecs and shapes, in the order chosen", async ({
    page,
  }) => {
    await openTool(page, "join-video");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        await fixture("join-a.webm", "a.webm"),
        await fixture("join-b.mp4", "b.mp4"),
        await fixture("join-c.webm", "c.webm"),
      ]);
    const list = page.getByRole("grid", { name: "Videos to join, in order" });
    const rows = list.getByRole("row");
    await expect(rows).toHaveCount(3, { timeout: 30_000 });
    await expect(rows.nth(1)).toContainText("0:01.00, 320 × 180, H.264, with sound");
    await expect(rows.nth(2)).toContainText(/0:01\.0\d, 180 × 320, VP8, with sound/);
    // About: each probe's length runs to its sound's last packet.
    await expect(page.getByText(/^Together about 0:03\.0\d\./)).toBeVisible();
    await expect(page.getByText(/^The videos aren't all the same shape\./)).toBeVisible();

    // c to the top, with the list's keys and with the button.
    await rows.filter({ hasText: "c.webm" }).click();
    await page.keyboard.press("Alt+ArrowUp");
    await press(page, "Move up");
    await expect(rows.nth(0)).toContainText("c.webm");
    await expect(rows.nth(1)).toContainText("a.webm");
    await expect(rows.nth(2)).toContainText("b.mp4");

    await page.getByRole("radio", { name: "WebM" }).click();
    await press(page, "Join 3 videos");
    const out = await savedVideo(page);
    expect(out.name).toBe("joined.webm");
    expect(out.container).toBe("webm");
    // The first, c, sets the size, 180 × 320, and the rate: three seconds at 30 a second.
    expect(out.video).toMatchObject({ width: 180, height: 320, frames: 90 });
    expect(out.hasAudio).toBe(true);
    // c's blue, then a's red, fitted inside with black bars above and below, then b's lime.
    expect(
      await coloursAt(out.bytes, out.type, [
        { seconds: 0.5, x: 90, y: 160 },
        { seconds: 1.5, x: 90, y: 160 },
        { seconds: 1.5, x: 90, y: 10 },
        { seconds: 2.5, x: 90, y: 160 },
      ]),
    ).toEqual(["blue", "red", "black", "lime"]);
    await expect(page.getByRole("status")).toContainText("Done: 3 seconds of WebM");
  });

  test("keeps focus in the list as videos are removed, then on the way to choose more", async ({
    page,
  }) => {
    await openTool(page, "join-video");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        await fixture("join-a.webm", "a.webm"),
        await fixture("join-c.webm", "c.webm"),
      ]);
    const list = page.getByRole("grid", { name: "Videos to join, in order" });
    const rows = list.getByRole("row");
    await expect(rows).toHaveCount(2, { timeout: 30_000 });
    await rows.filter({ hasText: "a.webm" }).click();
    await page.keyboard.press("Delete");
    await expect(rows).toHaveCount(1);
    expect(await list.evaluate((grid) => grid.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Delete");
    await expect(rows).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Choose videos" })).toBeFocused();
  });

  test("holds the list while the videos are joined, and Remove all stops it", async ({ page }) => {
    await openTool(page, "join-video");
    await page
      .locator('input[type="file"]')
      .setInputFiles([await fixture("long.mp4"), await fixture("join-a.webm", "a.webm")]);
    const rows = page.getByRole("grid", { name: "Videos to join, in order" }).getByRole("row");
    await expect(rows).toHaveCount(2, { timeout: 30_000 });
    await rows.filter({ hasText: "long.mp4" }).click();
    await press(page, "Join 2 videos");
    await expect(page.getByRole("status")).toHaveText("Making the new video…");
    // Neither the list's keys nor its buttons change it.
    await rows.filter({ hasText: "long.mp4" }).click();
    await page.keyboard.press("Alt+ArrowDown");
    await page.keyboard.press("Delete");
    await expect(rows.nth(0)).toContainText("long.mp4");
    await expect(rows).toHaveCount(2);
    for (const name of ["Move up", "Move down", "Remove"]) {
      await expect(page.getByRole("button", { name, exact: true })).toBeDisabled();
    }
    await expect(page.getByRole("radio", { name: "MP4" })).toBeDisabled();

    await press(page, "Remove all");
    await expect(rows).toHaveCount(0);
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Choose videos" })).toBeFocused();
    await page.waitForTimeout(2_000);
    await expect(page.getByRole("link", { name: /^Download / })).toHaveCount(0);
  });

  test("shows each video's warnings, listed and in the result, and refuses one under a second", async ({
    page,
  }) => {
    await openTool(page, "join-video");
    await chooseByKeyboard(page, "Choose videos", [
      await fixture("join-a.webm", "a.webm"),
      await fixture("large.webm"),
      await fixture("join-b.mp4", "b.mp4"),
    ]);
    const rows = page.getByRole("grid", { name: "Videos to join, in order" }).getByRole("row");
    await expect(rows).toHaveCount(3, { timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Choose videos" })).toBeFocused();
    // The SDK warns of a picture of 2560 × 1440 or more, before anything decodes it.
    const warning = page.getByText(
      "large.webm: This video's picture is large, and may play slowly on some devices.",
      { exact: true },
    );
    await expect(warning).toHaveCount(1);

    // In the middle, so its warning isn't the last insert's: it's kept all the same.
    await press(page, "Join 3 videos");
    const out = await savedVideo(page);
    expect(out.video).toMatchObject({ width: 320, height: 180, frames: 90 });
    await expect(warning).toHaveCount(2);

    await page.locator('input[type="file"]').setInputFiles(await fixture("short.webm"));
    await expect(page.getByRole("alert")).toHaveText(`short.webm: ${TOO_SHORT}`, {
      timeout: 30_000,
    });
    await expect(rows).toHaveCount(3);
  });

  test("names a file that isn't a video, as text", async ({ page }) => {
    await openTool(page, "join-video");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        await fixture("join-a.webm", "a.webm"),
        { name: "<i>notes</i>.webm", mimeType: "video/webm", buffer: Buffer.from("not a video") },
      ]);
    await expect(page.getByRole("alert")).toContainText("<i>notes</i>.webm: ", { timeout: 30_000 });
    await expect(page.locator("#app-tool-root i")).toHaveCount(0);
  });
});

test.describe("Rotate Video", () => {
  test("turns the picture a quarter clockwise, swapping its width and height", async ({ page }) => {
    await openTool(page, "rotate-video");
    await page.locator('input[type="file"]').setInputFiles(await fixture("marks.webm"));
    await expect(page.getByRole("radio", { name: "90° clockwise" })).toBeChecked({
      timeout: 30_000,
    });
    await expect(page.getByText("The new video will be 180 × 320")).toBeVisible();
    await press(page, "Rotate video");
    const out = await savedVideo(page);
    expect(out.name).toBe("marks-rotated.mp4");
    expect(out.video).toMatchObject({ width: 180, height: 320, frames: 90 });
    expect(out.hasAudio).toBe(true);
    // The coloured left half is now on top, and the white right half below.
    expect(
      await coloursAt(out.bytes, out.type, [
        { seconds: 0.2, x: 90, y: 60 },
        { seconds: 0.2, x: 90, y: 260 },
        { seconds: 1.5, x: 90, y: 60 },
      ]),
    ).toEqual(["red", "white", "lime"]);
  });
});

test.describe("Mute Video", () => {
  test("saves the picture with no sound track at all", async ({ page }) => {
    await openTool(page, "mute-video");
    await page.locator('input[type="file"]').setInputFiles(await fixture("marks.webm"));
    await expect(page.getByText("The new video has no sound track at all")).toBeVisible({
      timeout: 30_000,
    });
    // It saves no sound, so the line on this browser says nothing of sound.
    await expect(page.locator("[data-browser-support]")).toHaveText(
      "In this browser: MP4 or WebM.",
    );
    await press(page, "Remove the sound");
    const out = await savedVideo(page);
    expect(out.name).toBe("marks-muted.mp4");
    expect(out.video).toMatchObject({ width: 320, height: 180, frames: 90 });
    expect(out.hasAudio).toBe(false);
    expect(out.tracks).toHaveLength(1);
    expect(await coloursAt(out.bytes, out.type, [{ seconds: 2.5, x: 80, y: 90 }])).toEqual([
      "blue",
    ]);
    await expect(page.getByRole("status")).toContainText("Done: 3 seconds of MP4");
  });
});

test.describe("A browser without an H.264 encoder", () => {
  // Taken away in the page, which says what the browser saves, and in the
  // SDK's export worker, which proves each encoder before it uses it.
  const NO_H264 = `(() => {
    const ask = VideoEncoder.isConfigSupported.bind(VideoEncoder);
    VideoEncoder.isConfigSupported = (config) =>
      config.codec.startsWith("avc1") ? Promise.resolve({ supported: false, config }) : ask(config);
  })();
`;

  test("saves WebM when MP4 is chosen, as the page says", async ({ page }) => {
    await page.addInitScript(NO_H264);
    await page.route(/\/video-sdk\/[^/]+\/video\/export\.worker\.js$/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: NO_H264 + (await response.text()) });
    });
    await openTool(page, "mute-video");
    await page.locator('input[type="file"]').setInputFiles(await fixture("marks.webm"));
    await expect(page.locator("[data-browser-support]")).toHaveText(
      "In this browser: WebM only. It has no H.264 encoder, so it saves WebM even when MP4 is chosen.",
      { timeout: 30_000 },
    );
    await expect(page.getByRole("radio", { name: "MP4" })).toBeChecked();
    await press(page, "Remove the sound");
    const out = await savedVideo(page);
    expect(out.name).toBe("marks-muted.webm");
    expect(out.container).toBe("webm");
    expect(out.video).toMatchObject({ width: 320, height: 180, frames: 90 });
    await expect(
      page.getByText("This browser couldn't write MP4, so the new file is WebM."),
    ).toBeVisible();
    await expect(page.getByRole("status")).toContainText("Done: 3 seconds of WebM");
  });
});

test("the video tools reflow at 320 pixels wide with videos chosen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const slug of ["trim-video", "rotate-video", "mute-video", "join-video"]) {
    await openTool(page, slug);
    const files =
      slug === "join-video"
        ? [await fixture("join-a.webm", "a.webm"), await fixture("join-c.webm", "c.webm")]
        : [await fixture("marks.webm")];
    await page.locator('input[type="file"]').setInputFiles(files);
    await expect(page.getByText(/marks\.webm|c\.webm/).first()).toBeVisible({ timeout: 30_000 });
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, slug).toBeLessThanOrEqual(320);
  }
});
