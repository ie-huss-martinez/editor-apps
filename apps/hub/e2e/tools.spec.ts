import { readFile } from "node:fs/promises";
import { expect, expectSdkAssets, test } from "@editor-apps/build-config/playwright";
import type { Page } from "@playwright/test";
import { inspectPdf, lockedPdf, THREE_PAGES, TWO_PAGES } from "./fixture.ts";

// Each tool, end to end, on the build under production's policy. The
// `problems` fixture fails a test on a console error, a policy violation,
// a failed response or a request to another origin.

/** Opens a tool's page once its tool has hydrated and can answer. */
async function openTool(page: Page, slug: string): Promise<void> {
  await page.goto(`/tools/${slug}/`);
  await expect(page.locator("#app-tool-root")).toHaveAttribute("data-hydrated", "");
}

/** A PDF for the file input. */
function pdf(name: string, buffer: Buffer) {
  return { name, mimeType: "application/pdf", buffer };
}

/** Presses the tool's button, then its download link, and reads what was saved. */
async function made(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  const link = page.getByRole("link", { name: /^Download / });
  await expect(link).toBeVisible({ timeout: 30_000 });
  const saving = page.waitForEvent("download");
  await link.click();
  const saved = await saving;
  return {
    name: saved.suggestedFilename(),
    ...inspectPdf(await readFile(await saved.path())),
  };
}

test.describe("Merge PDF", () => {
  test("joins two PDFs into one, with the SDK's assets from this origin", async ({
    page,
    problems,
  }) => {
    await openTool(page, "merge-pdf");
    await page
      .locator('input[type="file"]')
      .setInputFiles([pdf("a.pdf", THREE_PAGES), pdf("b.pdf", TWO_PAGES)]);
    await expect(page.getByRole("button", { name: "Merge PDF" })).toBeEnabled();
    const out = await made(page, "Merge PDF");
    expect(out.header).toBe("%PDF-");
    expect(out.pages).toBe(5);
    expect(out.boxes).toEqual(["101x111", "202x222", "303x333", "404x444", "505x555"]);
    await expect(page.getByRole("status").first()).toContainText("Done: 5 pages");
    expectSdkAssets(problems, page, "@hussmartinez/pdf-sdk");
  });

  test("draws each file's first page on a canvas, under the policy", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("a.pdf", THREE_PAGES));
    const canvas = page.locator(".app-pdf-thumb-canvas").first();
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    // The pages are drawn, not blank: some pixel isn't transparent.
    expect(
      await canvas.evaluate((element: HTMLCanvasElement) =>
        element
          .getContext("2d")
          ?.getImageData(0, 0, element.width, element.height)
          .data.some((value) => value !== 0),
      ),
    ).toBe(true);
  });

  test("puts the files in order with the keyboard, and goes back to editing", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await page
      .locator('input[type="file"]')
      .setInputFiles([pdf("a.pdf", THREE_PAGES), pdf("b.pdf", TWO_PAGES)]);
    const names = page.locator(".app-pdf-card-name");
    await expect(names).toHaveText(["a.pdf", "b.pdf"]);
    await page.getByRole("group", { name: /^a\.pdf/ }).focus();
    await page.keyboard.press("Alt+ArrowRight");
    await expect(names).toHaveText(["b.pdf", "a.pdf"]);
    await expect(page.getByRole("group", { name: /^a\.pdf/ })).toBeFocused();
    const out = await made(page, "Merge PDF");
    expect(out.pages).toBe(5);
    await page.getByRole("button", { name: "Back to editing" }).click();
    await expect(page.getByRole("button", { name: "Merge PDF" })).toBeVisible();
    await expect(names).toHaveText(["b.pdf", "a.pdf"]);
  });

  test("reorders by dragging a card onto another", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await page
      .locator('input[type="file"]')
      .setInputFiles([pdf("a.pdf", THREE_PAGES), pdf("b.pdf", TWO_PAGES)]);
    const names = page.locator(".app-pdf-card-name");
    await expect(names).toHaveText(["a.pdf", "b.pdf"]);
    await page
      .getByRole("group", { name: /^b\.pdf/ })
      .dragTo(page.getByRole("group", { name: /^a\.pdf/ }));
    await expect(names).toHaveText(["b.pdf", "a.pdf"]);
  });

  test("turns a file and removes another, with each card's buttons", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await page
      .locator('input[type="file"]')
      .setInputFiles([pdf("a.pdf", THREE_PAGES), pdf("b.pdf", TWO_PAGES)]);
    await page.getByRole("button", { name: "Turn b.pdf right" }).click();
    const out = await made(page, "Merge PDF");
    expect(out.rotations).toEqual([90, 90]);
    await page.getByRole("button", { name: "Back to editing" }).click();
    await page.getByRole("button", { name: "Remove b.pdf" }).click();
    await expect(page.locator(".app-pdf-card-name")).toHaveText(["a.pdf"]);
    await expect(page.getByRole("button", { name: "Merge PDF" })).toBeDisabled();
  });

  test("offers the other PDF tools and the PDF Editor once it's done", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await page
      .locator('input[type="file"]')
      .setInputFiles([pdf("a.pdf", THREE_PAGES), pdf("b.pdf", TWO_PAGES)]);
    await made(page, "Merge PDF");
    const next = page
      .getByRole("list")
      .filter({ has: page.getByRole("link", { name: "Split PDF" }) });
    await expect(next.getByRole("link", { name: "Merge PDF" })).toHaveCount(0);
    await expect(next.getByRole("link", { name: "Rotate PDF" })).toBeVisible();
    await expect(next.getByRole("link", { name: "PDF Editor" })).toBeVisible();
  });

  test("refuses a password-protected PDF by its name, shown only as text", async ({ page }) => {
    await openTool(page, "merge-pdf");
    await page
      .locator('input[type="file"]')
      .setInputFiles(pdf("<b>locked</b>.pdf", lockedPdf("secret")));
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("<b>locked</b>.pdf", { timeout: 30_000 });
    await expect(alert).toContainText(/password/i);
    await expect(page.locator("#app-tool-root b")).toHaveCount(0);
  });
});

test.describe("Split PDF", () => {
  test("extracts the pages listed into a new PDF", async ({ page }) => {
    await openTool(page, "split-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("report.pdf", THREE_PAGES));
    await page.getByLabel("Pages to extract").fill("2-3");
    await expect(page.getByRole("button", { name: "Extract page 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const out = await made(page, "Split PDF");
    expect(out.name).toBe("report-pages-2-3.pdf");
    expect(out.pages).toBe(2);
    expect(out.boxes).toEqual(["202x222", "303x333"]);
  });

  test("picks pages by clicking them, and writes them in the field", async ({ page }) => {
    await openTool(page, "split-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("report.pdf", THREE_PAGES));
    await page.getByRole("button", { name: "Extract page 1" }).click();
    await page.getByRole("button", { name: "Extract page 3" }).click();
    await expect(page.getByLabel("Pages to extract")).toHaveValue("1, 3");
    const out = await made(page, "Split PDF");
    expect(out.boxes).toEqual(["101x111", "303x333"]);
  });

  test("picks a page with the keyboard", async ({ page }) => {
    await openTool(page, "split-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("report.pdf", THREE_PAGES));
    await page.getByRole("button", { name: "Extract page 1" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect(page.getByLabel("Pages to extract")).toHaveValue("2");
  });

  test("shows the download button's label, in light and dark", async ({ page }) => {
    await openTool(page, "split-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("report.pdf", THREE_PAGES));
    await page.getByLabel("Pages to extract").fill("1");
    await page.getByRole("button", { name: "Split PDF" }).click();
    const link = page.getByRole("link", { name: /^Download / });
    await expect(link).toBeVisible({ timeout: 30_000 });
    // The site's link colour once won over ui's button: teal on teal.
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const look = await link.evaluate((element) => {
        const style = getComputedStyle(element);
        return { text: style.color, background: style.backgroundColor };
      });
      expect(look.text, colorScheme).not.toBe(look.background);
    }
  });

  test("explains a page list that doesn't fit the PDF", async ({ page }) => {
    await openTool(page, "split-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("report.pdf", THREE_PAGES));
    await page.getByLabel("Pages to extract").fill("2-9");
    await page.getByRole("button", { name: "Split PDF" }).click();
    await expect(page.getByRole("alert")).toContainText("no page 9");
  });
});

test.describe("Rotate PDF", () => {
  test("turns the pages turned with their buttons", async ({ page }) => {
    await openTool(page, "rotate-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("scan.pdf", THREE_PAGES));
    await expect(page.getByRole("button", { name: "Rotate PDF" })).toBeDisabled();
    await page.getByRole("button", { name: "Turn page 2 right" }).click();
    const out = await made(page, "Rotate PDF");
    expect(out.name).toBe("scan-rotated.pdf");
    expect(out.pages).toBe(3);
    expect(out.rotations).toEqual([90]);
  });

  test("turns every page with Turn all left", async ({ page }) => {
    await openTool(page, "rotate-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("scan.pdf", THREE_PAGES));
    await page.getByRole("button", { name: "Turn all left" }).click();
    const out = await made(page, "Rotate PDF");
    expect(out.rotations).toEqual([270, 270, 270]);
  });
});

test.describe("Delete PDF Pages", () => {
  test("saves the PDF without the pages marked", async ({ page }) => {
    await openTool(page, "delete-pdf-pages");
    await page.locator('input[type="file"]').setInputFiles(pdf("doc.pdf", THREE_PAGES));
    await page.getByRole("button", { name: "Delete page 1" }).click();
    await expect(page.getByLabel("Pages to delete")).toHaveValue("1");
    const out = await made(page, "Delete pages");
    expect(out.pages).toBe(2);
    expect(out.boxes).toEqual(["202x222", "303x333"]);
  });

  test("saves the PDF without the pages typed", async ({ page }) => {
    await openTool(page, "delete-pdf-pages");
    await page.locator('input[type="file"]').setInputFiles(pdf("doc.pdf", THREE_PAGES));
    await page.getByLabel("Pages to delete").fill("3");
    await expect(page.getByRole("button", { name: "Delete page 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const out = await made(page, "Delete pages");
    expect(out.boxes).toEqual(["101x111", "202x222"]);
  });

  test("refuses to delete every page", async ({ page }) => {
    await openTool(page, "delete-pdf-pages");
    await page.locator('input[type="file"]').setInputFiles(pdf("doc.pdf", THREE_PAGES));
    await page.getByLabel("Pages to delete").fill("1-3");
    await page.getByRole("button", { name: "Delete pages" }).click();
    await expect(page.getByRole("alert")).toContainText("every page");
  });

  test("says when a file isn't a PDF", async ({ page }) => {
    await openTool(page, "delete-pdf-pages");
    await page
      .locator('input[type="file"]')
      .setInputFiles(pdf("fake.pdf", Buffer.from("hello, not a PDF")));
    await expect(page.getByRole("alert")).toContainText("isn't a PDF", { timeout: 30_000 });
  });
});

test.describe("JSON Formatter", () => {
  test("lays JSON out, minifies it, and says where invalid JSON stops", async ({ page }) => {
    await openTool(page, "json-formatter");
    const input = page.getByLabel("JSON", { exact: true });
    await input.fill('{"a":[1,2],"b":"x"}');
    await expect(page.getByLabel("Result")).toHaveValue(
      '{\n  "a": [\n    1,\n    2\n  ],\n  "b": "x"\n}',
    );
    await page.getByRole("radio", { name: "Minify" }).click();
    await expect(page.getByLabel("Result")).toHaveValue('{"a":[1,2],"b":"x"}');
    await input.fill('{"a":');
    await expect(page.getByRole("alert")).not.toBeEmpty();
    await expect(page.getByLabel("Result")).toHaveCount(0);
  });
});
