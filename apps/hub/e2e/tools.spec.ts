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
    await expect(page.getByRole("button", { name: "Merge 2 PDFs" })).toBeEnabled();
    const out = await made(page, "Merge 2 PDFs");
    expect(out.header).toBe("%PDF-");
    expect(out.pages).toBe(5);
    expect(out.boxes).toEqual(["101x111", "202x222", "303x333", "404x444", "505x555"]);
    await expect(page.getByRole("status").first()).toContainText("Done: 5 pages");
    expectSdkAssets(problems, page, "@hussmartinez/pdf-sdk");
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
    const out = await made(page, "Extract pages");
    expect(out.name).toBe("report-pages-2-3.pdf");
    expect(out.pages).toBe(2);
    expect(out.boxes).toEqual(["202x222", "303x333"]);
  });

  test("shows the download button's label, in light and dark", async ({ page }) => {
    await openTool(page, "split-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("report.pdf", THREE_PAGES));
    await page.getByLabel("Pages to extract").fill("1");
    await page.getByRole("button", { name: "Extract pages" }).click();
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
    await page.getByRole("button", { name: "Extract pages" }).click();
    await expect(page.getByRole("alert")).toContainText("no page 9");
  });
});

test.describe("Rotate PDF", () => {
  test("turns the pages listed", async ({ page }) => {
    await openTool(page, "rotate-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("scan.pdf", THREE_PAGES));
    await page.getByLabel("Pages to rotate").fill("2");
    const out = await made(page, "Rotate pages");
    expect(out.name).toBe("scan-rotated.pdf");
    expect(out.pages).toBe(3);
    expect(out.rotations).toEqual([90]);
  });

  test("turns every page when none is listed", async ({ page }) => {
    await openTool(page, "rotate-pdf");
    await page.locator('input[type="file"]').setInputFiles(pdf("scan.pdf", THREE_PAGES));
    await page.getByRole("radio", { name: "Left, 90°" }).click();
    const out = await made(page, "Rotate pages");
    expect(out.rotations).toEqual([270, 270, 270]);
  });
});

test.describe("Delete PDF Pages", () => {
  test("saves the PDF without the pages listed", async ({ page }) => {
    await openTool(page, "delete-pdf-pages");
    await page.locator('input[type="file"]').setInputFiles(pdf("doc.pdf", THREE_PAGES));
    await page.getByLabel("Pages to delete").fill("1");
    const out = await made(page, "Delete pages");
    expect(out.pages).toBe(2);
    expect(out.boxes).toEqual(["202x222", "303x333"]);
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
