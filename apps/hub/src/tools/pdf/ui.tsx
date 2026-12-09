import { ButtonLink, FileDropZone, type FileRejection, ProgressBar } from "@hussmartinez/ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { appConfig } from "../../app.config.ts";
import { pageCountText } from "./pages.ts";
import type { OpenedPdf } from "./sdk.ts";

/**
 * What the four PDF tools share on screen: choosing files, the work's
 * progress and errors, the download, and the way to the PDF editor.
 *
 * Nothing here touches the browser while rendering, so each tool renders to
 * HTML at build time and hydrates to the same markup. The SDK loads only
 * when a file is chosen.
 */

type Sdk = typeof import("./sdk.ts");

/** A PDF a tool made, ready to download. */
export interface PdfResult {
  readonly blob: Blob;
  readonly name: string;
  readonly pageCount: number;
}

/** A result, with the object URL it's downloaded from while it's shown. */
interface KeptResult extends PdfResult {
  readonly url: string;
}

export interface PdfWork {
  /** What's running: reading the chosen files, or building the new one. */
  readonly busy: "reading" | "building" | undefined;
  /** The build's fraction done, from 0 to 1, once it's reported. */
  readonly progress: number | undefined;
  readonly error: string | undefined;
  readonly result: KeptResult | undefined;
  /**
   * Runs work with the SDK, stopping any that's running, and clearing the
   * last result and error. Resolves to the work's value, or `undefined` if
   * it failed, which `error` then says, or was stopped or replaced by later
   * work, even if it finished.
   */
  run<Value>(
    kind: "reading" | "building",
    work: (sdk: Sdk, signal: AbortSignal, onProgress: (fraction: number) => void) => Promise<Value>,
  ): Promise<Value | undefined>;
  /** Shows an error that isn't the SDK's, such as a page list that doesn't read. */
  fail(error: string): void;
  /** Keeps a PDF the work made, for download, in place of the last. */
  finish(result: PdfResult): void;
}

/**
 * An error a tool words itself, such as one naming the file that failed.
 * `run` shows its message as it is, as text.
 */
export class ToolError extends Error {}

/** The state of a tool's work with the SDK. Work still running stops when the tool goes. */
export function usePdfWork(): PdfWork {
  const [busy, setBusy] = useState<PdfWork["busy"]>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<KeptResult>();
  const running = useRef<AbortController>(undefined);
  useEffect(() => () => running.current?.abort(), []);
  // A result's URL is freed once another replaces it, or the tool goes.
  useEffect(() => {
    if (!result) return;
    return () => URL.revokeObjectURL(result.url);
  }, [result]);

  const run: PdfWork["run"] = useCallback(async (kind, work) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setBusy(kind);
    setProgress(undefined);
    setError(undefined);
    setResult(undefined);
    let sdk: Sdk | undefined;
    try {
      sdk = await import("./sdk.ts");
      const value = await work(sdk, controller.signal, (fraction) => {
        if (running.current === controller) setProgress(fraction);
      });
      // Work that was stopped or replaced, but finished anyway, is dropped:
      // only the latest run may show a result.
      if (running.current !== controller || controller.signal.aborted) return undefined;
      return value;
    } catch (caught) {
      if (running.current !== controller || controller.signal.aborted) return undefined;
      setError(
        caught instanceof ToolError
          ? caught.message
          : sdk
            ? sdk.errorText(caught)
            : "The PDF tools couldn't load. Check the connection, reload the page and try again.",
      );
      return undefined;
    } finally {
      if (running.current === controller) {
        running.current = undefined;
        setBusy(undefined);
        setProgress(undefined);
      }
    }
  }, []);

  const fail = useCallback((message: string) => {
    setResult(undefined);
    setError(message);
  }, []);

  const finish = useCallback((made: PdfResult) => {
    setResult({ ...made, url: URL.createObjectURL(made.blob) });
  }, []);

  return { busy, progress, error, result, run, fail, finish };
}

/** Text for files the drop zone turned away. */
export function rejectionText(rejections: readonly FileRejection[]): string {
  if (rejections.some(({ reason }) => reason === "count")) return "Choose one PDF at a time.";
  if (rejections.some(({ reason }) => reason === "directory"))
    return "Choose PDF files, not a folder.";
  return "That isn't a PDF. Choose a file whose name ends in .pdf.";
}

interface PdfDropZoneProps {
  readonly work: PdfWork;
  readonly multiple?: boolean;
  readonly onFiles: (files: File[]) => void;
}

/** Where a person chooses or drops their PDFs. */
export function PdfDropZone({ work, multiple = false, onFiles }: PdfDropZoneProps) {
  return (
    <FileDropZone
      accept="application/pdf,.pdf"
      multiple={multiple}
      disabled={work.busy !== undefined}
      buttonLabel={multiple ? "Choose PDFs" : "Choose a PDF"}
      hint={multiple ? "or drop PDF files here" : "or drop a PDF here"}
      onFiles={onFiles}
      onFilesRejected={(rejections) => work.fail(rejectionText(rejections))}
    />
  );
}

/**
 * A single-file tool's PDF: the one chosen, once it has opened. Choosing
 * another replaces it.
 */
export function useChosenPdf(work: PdfWork): [OpenedPdf | undefined, (files: File[]) => void] {
  const [pdf, setPdf] = useState<OpenedPdf>();
  const { run } = work;
  const choose = useCallback(
    (files: File[]) => {
      const [file] = files;
      if (!file) return;
      setPdf(undefined);
      void run("reading", (sdk, signal) => sdk.openPdf(file, signal)).then((opened) => {
        if (opened) setPdf(opened);
      });
    },
    [run],
  );
  return [pdf, choose];
}

/** The chosen file's name, shown only as text, and its pages. */
export function ChosenFile({ pdf }: { readonly pdf: OpenedPdf }) {
  return (
    <p className="app-pdf-file">
      <span className="app-pdf-file-name">{pdf.file.name}</span>{" "}
      <span className="app-pdf-file-pages">{pageCountText(pdf.pageCount)}</span>
    </p>
  );
}

/**
 * The work's progress, its error, and the download once it's done. The
 * status line is always in the page, so screen readers announce what
 * changes in it.
 */
export function WorkStatus({ work }: { readonly work: PdfWork }) {
  return (
    <>
      <div role="status" className="app-pdf-status">
        {work.busy === "reading" && "Reading the PDF…"}
        {work.busy === "building" && "Making the new PDF…"}
        {work.result &&
          `Done: ${pageCountText(work.result.pageCount)}. The new PDF is ready to download.`}
      </div>
      {work.busy && (
        <ProgressBar
          label={work.busy === "reading" ? "Reading the PDF" : "Making the new PDF"}
          {...(work.progress === undefined ? {} : { value: work.progress, max: 1 })}
        />
      )}
      {work.error && (
        <p className="app-tool-error" role="alert">
          {work.error}
        </p>
      )}
      {work.result && <Download result={work.result} />}
    </>
  );
}

/** A link that saves the result. */
function Download({ result }: { readonly result: KeptResult }) {
  return (
    <p className="app-pdf-download">
      <ButtonLink href={result.url} download={result.name} variant="primary">
        Download {result.name}
      </ButtonLink>
    </p>
  );
}

const pdfEditor = appConfig.editors.find(({ name }) => name === "PDF Editor");

/** The way to the full PDF editor, for anything more. */
export function EditorLink() {
  if (!pdfEditor) return null;
  return (
    <p className="app-pdf-editor-link">
      Need more? The <a href={pdfEditor.url}>{pdfEditor.name}</a> also reorders and inserts pages,
      shows them as you work, and opens password-protected PDFs.
    </p>
  );
}
