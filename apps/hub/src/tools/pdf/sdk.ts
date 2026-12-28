import {
  createPdfJsEngine,
  createPdfProcessor,
  isPdfError,
  type PdfBuildJob,
  type PdfDocumentHandle,
  type PdfEngine,
  type PdfProcessor,
  type PdfRotation,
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
  /**
   * Draws the file's pages small, for the page grid. Call `thumbs.release()`
   * once the file leaves the screen, to free what it holds.
   */
  readonly thumbs: PdfThumbs;
}

/** What a thumbnail is drawn within, in CSS pixels. */
export const THUMB_WIDTH = 144;
export const THUMB_HEIGHT = 188;

/** How long a file's document stays open, with no thumbnail being drawn, before it's closed. */
const THUMBS_IDLE_MS = 30_000;

/** Draws small pictures of a file's pages. See {@link OpenedPdf.thumbs}. */
export interface PdfThumbs {
  /**
   * Draws a page into a canvas, inside {@link THUMB_WIDTH} by
   * {@link THUMB_HEIGHT}, turned by `rotation` more than it already is. One
   * page at a time per file, in the order asked. Rejects if `signal` stops it.
   */
  render(
    pageIndex: number,
    canvas: HTMLCanvasElement,
    options: { readonly rotation?: PdfRotation; readonly signal: AbortSignal },
  ): Promise<void>;
  /** Closes the file's document and refuses further drawing. */
  release(): void;
}

/**
 * Pictures of a file's pages. The document opens when the first page is
 * asked for, stays open while pages are being drawn, and closes after
 * {@link THUMBS_IDLE_MS} without one (it reopens if another is asked for),
 * so a large file isn't held in memory while it's only listed.
 */
function createThumbs(file: File): PdfThumbs {
  let opening: Promise<PdfDocumentHandle> | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let released = false;

  function close(): void {
    const closing = opening;
    opening = undefined;
    void closing?.then(
      (document) => document.destroy(),
      () => undefined,
    );
  }

  function open(): Promise<PdfDocumentHandle> {
    if (!opening) {
      engine ??= createPdfJsEngine({ assetsUrl: __PDF_SDK_ASSETS_URL__ });
      const opened = (async () => engine.open(await file.arrayBuffer(), { transfer: true }))();
      opening = opened;
      // A file that wouldn't open is tried again by the next page asked for.
      opened.catch(() => {
        if (opening === opened) opening = undefined;
      });
    }
    return opening;
  }

  return {
    render(pageIndex, canvas, { rotation = 0, signal }) {
      if (released) return Promise.reject(new DOMException("Released", "AbortError"));
      waiting += 1;
      clearTimeout(idle);
      const job = queue.then(async () => {
        signal.throwIfAborted();
        const document = await open();
        signal.throwIfAborted();
        const page = await document.getPage(pageIndex, { signal });
        const sideways = (page.rotation + rotation) % 180 !== 0;
        const scale = Math.min(
          THUMB_WIDTH / (sideways ? page.height : page.width),
          THUMB_HEIGHT / (sideways ? page.width : page.height),
        );
        await document.renderPage(pageIndex, canvas, {
          scale,
          pixelRatio: Math.min(globalThis.devicePixelRatio || 1, 2),
          rotation,
          signal,
        });
      });
      // A page that fails or is stopped doesn't hold up the pages behind it.
      queue = job.catch(() => undefined);
      return job.finally(() => {
        waiting -= 1;
        if (waiting === 0 && !released) idle = setTimeout(close, THUMBS_IDLE_MS);
      });
    },
    release() {
      released = true;
      clearTimeout(idle);
      close();
    },
  };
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
    return { file, pageCount: document.pageCount, thumbs: createThumbs(file) };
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
