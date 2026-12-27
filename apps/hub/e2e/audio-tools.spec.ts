import { readFile, writeFile } from "node:fs/promises";
import { expect, expectSdkAssets, test } from "@editor-apps/build-config/playwright";
import type { Page } from "@playwright/test";
import { flacFile, frequency, readWav, rms, toneSamples, toneWav } from "./audio.ts";

// Each audio tool, end to end, on the build under production's policy, on
// recordings written by the tests (audio.ts): tones of known frequency and
// length. Each reads the WAV it downloaded, down to its samples. The
// `problems` fixture fails a test on a console error, a policy violation,
// a failed response or a request to another origin.

const RATE = 44_100;

/** Opens a tool's page once its tool has hydrated and can answer. */
async function openTool(page: Page, slug: string): Promise<void> {
  await page.goto(`/tools/${slug}/`);
  await expect(page.locator("#app-tool-root")).toHaveAttribute("data-hydrated", "");
}

function audioFile(name: string, buffer: Buffer, mimeType = "audio/wav") {
  return { name, mimeType, buffer };
}

/** Waits for the download link, saves the file, and reads it as a WAV. */
async function savedWav(page: Page) {
  const link = page.getByRole("link", { name: /^Download / });
  await expect(link).toBeVisible({ timeout: 30_000 });
  const saving = page.waitForEvent("download");
  await link.click();
  const saved = await saving;
  const bytes = await readFile(await saved.path());
  return { name: saved.suggestedFilename(), ...readWav(bytes) };
}

/** Types into a field, replacing what's there, from the keyboard. */
async function typeInto(page: Page, label: string, text: string): Promise<void> {
  const field = page.getByRole("textbox", { name: label, exact: true });
  await field.focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(text);
}

/** Presses a button from the keyboard. */
async function press(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).focus();
  await page.keyboard.press("Enter");
}

/** Within a few hertz: zero crossings over a short stretch are counted in whole cycles. */
function expectHertz(measured: number, hertz: number, what: string): void {
  expect(Math.abs(measured - hertz), `${what}: ${measured} Hz`).toBeLessThanOrEqual(hertz * 0.03);
}

test.describe("Trim Audio", () => {
  test("keeps the part between the times typed, with the SDK's worker from this origin", async ({
    page,
    problems,
  }) => {
    await openTool(page, "trim-audio");
    // A second each of 440, 880 and 1,320 Hz.
    const tones = toneWav(RATE, [
      { hertz: 440, seconds: 1 },
      { hertz: 880, seconds: 1 },
      { hertz: 1_320, seconds: 1 },
    ]);
    await page.locator('input[type="file"]').setInputFiles(audioFile("<b>talk</b>.wav", tones));
    // The name is text, never markup.
    await expect(page.getByText("<b>talk</b>.wav")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#app-tool-root b")).toHaveCount(0);
    await expect(page.getByText("0:03.00, uncompressed audio, mono, 44,100 Hz")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "End", exact: true })).toHaveValue("0:03.00");

    await typeInto(page, "Start", "0:01");
    await typeInto(page, "End", "2.5");
    await press(page, "Trim audio");
    const out = await savedWav(page);
    // WebKit saves spaces in a name as underscores.
    expect(out.name).toMatch(/^b[ _]talk[ _]b-trimmed\.wav$/);
    expect(out).toMatchObject({ rate: RATE, channels: 1, bits: 16, format: 1 });
    expect(out.frames).toBe(1.5 * RATE);
    // It starts a second in, on the 880 Hz tone, and ends half way through the 1,320 Hz one.
    expectHertz(frequency(out, 0.1, 0.9), 880, "the start");
    expectHertz(frequency(out, 1.1, 1.5), 1_320, "the end");
    await expect(page.getByRole("status")).toContainText("Done: 1.5 seconds of 16-bit WAV");
    expectSdkAssets(problems, page, "@hussmartinez/audio-sdk");
  });

  test("explains a time that doesn't read, or is past the end", async ({ page }) => {
    await openTool(page, "trim-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles(audioFile("tone.wav", toneWav(RATE, [{ hertz: 440, seconds: 2 }])));
    await expect(page.getByRole("textbox", { name: "End", exact: true })).toHaveValue("0:02.00", {
      timeout: 30_000,
    });
    await typeInto(page, "End", "9");
    await press(page, "Trim audio");
    await expect(page.getByRole("alert")).toHaveText(
      "The end is after the recording ends, at 0:02.00.",
    );
    await typeInto(page, "Start", "soon");
    await press(page, "Trim audio");
    await expect(page.getByRole("alert")).toContainText("The start doesn't read as a time.");
    await expect(page.getByRole("link", { name: /^Download / })).toHaveCount(0);
  });

  test("says when a file isn't audio", async ({ page }) => {
    await openTool(page, "trim-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles(audioFile("fake.wav", Buffer.from("hello, not a recording")));
    await expect(page.getByRole("alert")).not.toBeEmpty({ timeout: 30_000 });
    await expect(page.getByRole("textbox", { name: "Start", exact: true })).toHaveCount(0);
  });

  test("stops reading a recording when asked, and takes the next one", async ({ page }) => {
    await openTool(page, "trim-audio");
    // Ten minutes of stereo, 115 MB: long enough to stop while it's read.
    // Playwright takes a file that large only from a path.
    const long = test.info().outputPath("long.wav");
    await writeFile(long, toneWav(48_000, [{ hertz: 440, seconds: 600 }], 2));
    await page.locator('input[type="file"]').setInputFiles(long);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("status")).toHaveText("Stopped.");
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Start", exact: true })).toHaveCount(0);

    await page
      .locator('input[type="file"]')
      .setInputFiles(audioFile("short.wav", toneWav(RATE, [{ hertz: 440, seconds: 1 }])));
    await expect(page.getByRole("textbox", { name: "End", exact: true })).toHaveValue("0:01.00", {
      timeout: 30_000,
    });
    await expect(page.getByText("long.wav")).toHaveCount(0);
  });
});

test.describe("Join Audio", () => {
  test("joins recordings end to end, in the order chosen", async ({ page }) => {
    await openTool(page, "join-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        audioFile("a.wav", toneWav(RATE, [{ hertz: 440, seconds: 1 }])),
        audioFile("b.wav", toneWav(RATE, [{ hertz: 880, seconds: 0.5 }])),
        audioFile("c.wav", toneWav(RATE, [{ hertz: 1_320, seconds: 0.25 }])),
        audioFile("d.wav", toneWav(RATE, [{ hertz: 660, seconds: 0.25 }])),
      ]);
    const list = page.getByRole("grid", { name: "Recordings to join, in order" });
    const rows = list.getByRole("row");
    await expect(rows).toHaveCount(4, { timeout: 30_000 });
    await expect(page.getByText(/^Together about 0:02\.00\./)).toBeVisible();

    // c to the top, with the list's keys and with the button, then d removed.
    await rows.filter({ hasText: "c.wav" }).click();
    await page.keyboard.press("Alt+ArrowUp");
    await press(page, "Move up");
    await rows.filter({ hasText: "d.wav" }).click();
    await page.keyboard.press("Delete");
    await expect(rows).toHaveCount(3);
    // Focus stays in the list, on the recording that took d's place.
    await expect(list.locator(":focus")).toContainText("b.wav");
    await expect(rows.nth(0)).toContainText("c.wav");
    await expect(rows.nth(1)).toContainText("a.wav");
    await expect(rows.nth(2)).toContainText("b.wav");

    await press(page, "Join 3 recordings");
    const out = await savedWav(page);
    expect(out.name).toBe("joined.wav");
    expect(out).toMatchObject({ rate: RATE, channels: 1, bits: 16 });
    expect(out.frames).toBe(1.75 * RATE);
    expectHertz(frequency(out, 0.02, 0.23), 1_320, "c, first");
    expectHertz(frequency(out, 0.3, 1.2), 440, "a, second");
    expectHertz(frequency(out, 1.3, 1.7), 880, "b, last");
    await expect(page.getByRole("status")).toContainText("Done: 1.75 seconds of 16-bit WAV");
  });

  test("joins recordings at different rates and channel counts, without a gap", async ({
    page,
  }) => {
    await openTool(page, "join-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        audioFile("mono.wav", toneWav(RATE, [{ hertz: 440, seconds: 1 }])),
        audioFile("stereo.wav", toneWav(48_000, [{ hertz: 880, seconds: 0.5 }], 2)),
      ]);
    await expect(page.getByRole("button", { name: "Join 2 recordings" })).toBeEnabled({
      timeout: 30_000,
    });
    await press(page, "Join 2 recordings");
    const out = await savedWav(page);
    // The first recording's rate, and the wider one's channels.
    expect(out).toMatchObject({ rate: RATE, channels: 2, bits: 16 });
    expect(out.frames).toBe(1.5 * RATE);
    for (const channel of [0, 1]) {
      // The mono recording plays in both channels, and the stereo one,
      // converted to 44,100 Hz, keeps its pitch.
      expectHertz(frequency(out, 0.1, 0.9, channel), 440, `mono, channel ${channel}`);
      expectHertz(frequency(out, 1.1, 1.4, channel), 880, `stereo, channel ${channel}`);
      // No silence where they meet: every 2 ms around the seam has sound.
      for (let at = 0.98; at < 1.02; at += 0.002) {
        expect(
          rms(out, at, at + 0.002, channel),
          `${at.toFixed(3)} s, channel ${channel}`,
        ).toBeGreaterThan(0.05);
      }
    }
  });

  test("gives focus to the drop zone's button once every recording is removed", async ({
    page,
  }) => {
    await openTool(page, "join-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        audioFile("a.wav", toneWav(RATE, [{ hertz: 440, seconds: 0.2 }])),
        audioFile("b.wav", toneWav(RATE, [{ hertz: 880, seconds: 0.2 }])),
      ]);
    const rows = page.getByRole("grid", { name: "Recordings to join, in order" }).getByRole("row");
    await expect(rows).toHaveCount(2, { timeout: 30_000 });
    await rows.filter({ hasText: "a.wav" }).click();
    await page.keyboard.press("Delete");
    await expect(rows).toHaveCount(1);
    await press(page, "Remove");
    await expect(rows).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Choose recordings" })).toBeFocused();
  });

  test("names a file that isn't audio, as text", async ({ page }) => {
    await openTool(page, "join-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles([
        audioFile("a.wav", toneWav(RATE, [{ hertz: 440, seconds: 1 }])),
        audioFile("<i>notes</i>.wav", Buffer.from("hello, not a recording")),
      ]);
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("<i>notes</i>.wav: ", { timeout: 30_000 });
    await expect(page.locator("#app-tool-root i")).toHaveCount(0);
  });
});

test.describe("Fade Audio", () => {
  test("fades in from silence and out to silence, leaving the middle", async ({ page }) => {
    await openTool(page, "fade-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles(audioFile("song.wav", toneWav(RATE, [{ hertz: 440, seconds: 2 }])));
    await expect(page.getByText("song.wav")).toBeVisible({ timeout: 30_000 });
    await typeInto(page, "Fade in", "0.5");
    await typeInto(page, "Fade out", "0:00.5");
    await page.getByRole("radio", { name: "32-bit float" }).click();
    await press(page, "Fade audio");
    const out = await savedWav(page);
    expect(out.name).toBe("song-faded.wav");
    expect(out).toMatchObject({ rate: RATE, channels: 1, bits: 32, format: 3 });
    expect(out.frames).toBe(2 * RATE);
    // A tone at 0.5 has an RMS of 0.5 / √2. The fades rise and fall evenly:
    // silent at the ends, half way at a quarter of a second in and out.
    const full = 0.5 / Math.SQRT2;
    expect(rms(out, 0, 0.01)).toBeLessThan(full * 0.03);
    expect(rms(out, 0.24, 0.26)).toBeCloseTo(full / 2, 1);
    expect(rms(out, 0.75, 1.25)).toBeCloseTo(full, 2);
    expect(rms(out, 1.74, 1.76)).toBeCloseTo(full / 2, 1);
    expect(rms(out, 1.99, 2)).toBeLessThan(full * 0.03);
    await expect(page.getByRole("status")).toContainText("Done: 2 seconds of 32-bit float WAV");
  });

  test("refuses fades longer than the recording", async ({ page }) => {
    await openTool(page, "fade-audio");
    await page
      .locator('input[type="file"]')
      .setInputFiles(audioFile("short.wav", toneWav(RATE, [{ hertz: 440, seconds: 1 }])));
    await expect(page.getByText("short.wav")).toBeVisible({ timeout: 30_000 });
    // The defaults, two seconds each, don't fit a second.
    await press(page, "Fade audio");
    await expect(page.getByRole("alert")).toHaveText(
      "The fades together are longer than the recording, which is 0:01.00.",
    );
  });
});

test.describe("Codecs", () => {
  test("opens FLAC where the browser decodes it, and says so where it doesn't", async ({
    page,
    browserName,
  }) => {
    await openTool(page, "trim-audio");
    const flac = flacFile(toneSamples(RATE, [{ hertz: 440, seconds: 1 }]), RATE);
    await page
      .locator('input[type="file"]')
      .setInputFiles(audioFile("tone.flac", flac, "audio/flac"));
    // audio-sdk's codec table (docs/capabilities.md): Playwright's WebKit,
    // which isn't Safari, has no FLAC decoder.
    if (browserName === "webkit") {
      await expect(page.getByRole("alert")).toContainText("This file is FLAC.", {
        timeout: 30_000,
      });
      return;
    }
    await expect(page.getByText("0:01.00, FLAC, mono, 44,100 Hz")).toBeVisible({
      timeout: 30_000,
    });
    await press(page, "Trim audio");
    const out = await savedWav(page);
    expect(out.frames).toBe(RATE);
    expectHertz(frequency(out, 0.1, 0.9), 440, "the tone");
  });
});

test("the audio tools reflow at 320 pixels wide with recordings chosen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const tone = () =>
    audioFile(
      "a-recording-with-a-rather-long-name-that-must-wrap.wav",
      toneWav(RATE, [{ hertz: 440, seconds: 1 }]),
    );
  for (const slug of ["trim-audio", "fade-audio"]) {
    await openTool(page, slug);
    await page.locator('input[type="file"]').setInputFiles(tone());
    await expect(page.getByRole("radio", { name: "32-bit float" })).toBeVisible({
      timeout: 30_000,
    });
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, slug).toBeLessThanOrEqual(320);
  }
  await openTool(page, "join-audio");
  await page.locator('input[type="file"]').setInputFiles([tone(), tone()]);
  await expect(page.getByRole("row")).toHaveCount(2, { timeout: 30_000 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, "join-audio").toBeLessThanOrEqual(320);
});
