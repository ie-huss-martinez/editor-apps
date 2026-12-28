import type { FileRejection } from "@hussmartinez/ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { OpenedPdf } from "./sdk.ts";

/**
 * What the four PDF tools share in their state: the work with the SDK, its
 * result and errors, and the PDF a single-file tool has chosen. What they
 * share on screen is in `flow.tsx`.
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
  /** Puts the result away, to go back to the work. */
  dismiss(): void;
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

  const dismiss = useCallback(() => setResult(undefined), []);

  return { busy, progress, error, result, run, fail, finish, dismiss };
}

/** Text for files the drop zone turned away. */
export function rejectionText(rejections: readonly FileRejection[]): string {
  if (rejections.some(({ reason }) => reason === "count")) return "Choose one PDF at a time.";
  if (rejections.some(({ reason }) => reason === "directory"))
    return "Choose PDF files, not a folder.";
  return "That isn't a PDF. Choose a file whose name ends in .pdf.";
}

/**
 * A single-file tool's PDF: the one chosen, once it has opened. Choosing
 * another replaces it, and the replaced one, and the one left when the tool
 * goes, frees what its thumbnails hold.
 */
export function useChosenPdf(work: PdfWork): [OpenedPdf | undefined, (files: File[]) => void] {
  const [pdf, setPdf] = useState<OpenedPdf>();
  const { run } = work;
  useEffect(() => () => pdf?.thumbs.release(), [pdf]);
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
