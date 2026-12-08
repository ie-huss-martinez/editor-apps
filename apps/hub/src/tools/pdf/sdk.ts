import {
  createPdfJsEngine,
  createPdfProcessor,
  isPdfError,
  type PdfBuildJob,
  type PdfEngine,
  type PdfProcessor,
  pdfLimits,
  pdfMessages,
} from "@hussmartinez/pdf-sdk";
import { createMessages } from "@hussmartinez/sdk-core";

/**
 * The PDF tools' use of pdf-sdk's headless core: pdf.js reads a file, and
 * qpdf, in a worker, builds the new one. Both load from the site's own
 * origin (`sdk-assets.ts`), and only when a file is first chosen: the tools
 * import this module when they need it, never at render.
 */

const policy = pdfLimits.resolve();
const messages = createMessages(pdfMessages, { locale: "en" });

let engine: PdfEngine | undefined;
let processor: PdfProcessor | undefined;

/** A PDF a person chose, read far enough to know it opens, and its pages. */
export interface OpenedPdf {
  readonly file: File;
  readonly pageCount: number;
}

/**
 * Opens a file to check that it's a PDF this tool can read, and counts its
 * pages. A file that needs a password is refused: the tools don't ask for
 * one, the PDF editor does.
 */
export async function openPdf(file: File, signal?: AbortSignal): Promise<OpenedPdf> {
  policy.check("maxFileSize", file.size);
  engine ??= createPdfJsEngine({ assetsUrl: __PDF_SDK_ASSETS_URL__ });
  const document = await engine.open(await file.arrayBuffer(), {
    transfer: true,
    ...(signal ? { signal } : {}),
  });
  try {
    policy.check("maxPages", document.pageCount);
    return { file, pageCount: document.pageCount };
  } finally {
    await document.destroy();
  }
}

/** Checks how many files a tool is given at once. */
export function checkFileCount(count: number): void {
  policy.check("maxFiles", count);
}

/**
 * Builds a new PDF. `job` says which pages of which files, and the bytes of
 * each file are read here.
 *
 * @param onProgress - The fraction done, from 0 to 1.
 */
export async function buildPdf(
  files: Readonly<Record<string, File>>,
  job: Omit<PdfBuildJob, "sources">,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  policy.check("maxPages", job.pages.length);
  const sources = await Promise.all(
    Object.entries(files).map(async ([id, file]) => ({
      id,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
  processor ??= createPdfProcessor({ assetsUrl: __PDF_SDK_ASSETS_URL__ });
  const bytes = await processor.build(
    { ...job, sources },
    {
      transfer: true,
      onProgress: ({ fraction }) => onProgress(fraction),
      ...(signal ? { signal } : {}),
    },
  );
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

/**
 * What to tell a person when a file can't be read or built: the SDK's text
 * for its error code, never the error's own message, which may hold text
 * from the file.
 */
export function errorText(error: unknown): string {
  if (isPdfError(error, "PASSWORD_REQUIRED")) {
    return "This PDF is protected with a password. Open it in the PDF Editor, which asks for it.";
  }
  return messages.error(error);
}

/** Whether the work was stopped on purpose, such as by leaving the page. */
export function isAborted(error: unknown): boolean {
  return isPdfError(error, "ABORTED");
}
