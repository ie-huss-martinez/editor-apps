import { ButtonLink, FileDropZone, type FileRejection, ProgressBar } from "@hussmartinez/ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { appConfig } from "../../app.config.ts";
import type { OpenedImage } from "./engine.ts";
import {
  ACCEPTED_TYPES,
  bytesText,
  FORMAT_NAMES,
  metadataText,
  type OutputType,
  sizeText,
} from "./files.ts";

/**
 * What the image tools share on screen: choosing an image, its preview,
 * the work's progress and errors, the new image and its download, and the
 * way to the image editor.
 *
 * Nothing here touches the browser while rendering, so each tool renders to
 * HTML at build time and hydrates to the same markup. The SDK loads only
 * when a file is chosen.
 *
 * Previews are drawn on a canvas from bitmaps, never shown as `blob:` or
 * `data:` images, so the policy's `img-src` stays `'self'`.
 */

type Engine = typeof import("./engine.ts");

/** An image a tool made, ready to download. */
export interface ImageResult {
  readonly blob: Blob;
  readonly name: string;
  readonly type: OutputType;
  readonly width: number;
  readonly height: number;
  /** Anything more to say about it, such as how much smaller it is. */
  readonly note?: string;
}

/** A result, with the object URL it's downloaded from while it's shown. */
interface KeptResult extends ImageResult {
  readonly url: string;
}

export interface ImageWork {
  /** What's running: opening the chosen image, or making the new one. */
  readonly busy: "reading" | "building" | undefined;
  /** The work's fraction done, from 0 to 1, once it's reported. */
  readonly progress: number | undefined;
  readonly error: string | undefined;
  readonly result: KeptResult | undefined;
  /**
   * Runs work with the SDK, stopping any that's running, and clearing the
   * last result and error. Resolves to the work's value, or `undefined` if
   * it failed, which `error` then says, or was stopped.
   */
  run<Value>(
    kind: "reading" | "building",
    work: (
      engine: Engine,
      signal: AbortSignal,
      onProgress: (fraction: number) => void,
    ) => Promise<Value>,
  ): Promise<Value | undefined>;
  /** Shows an error that isn't the SDK's. */
  fail(error: string): void;
  /** Keeps an image the work made, for download, in place of the last. */
  finish(result: ImageResult): void;
  /** Stops any work running, and forgets the last result and error, such as when the edits change. */
  clear(): void;
}

/**
 * An error a tool words itself, such as one about the format chosen. `run`
 * shows its message as it is, as text.
 */
export class ToolError extends Error {}

/** The state of a tool's work with the SDK. Work still running stops when the tool goes. */
export function useImageWork(): ImageWork {
  const [busy, setBusy] = useState<ImageWork["busy"]>();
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

  const run: ImageWork["run"] = useCallback(async (kind, work) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setBusy(kind);
    setProgress(undefined);
    setError(undefined);
    setResult(undefined);
    let engine: Engine | undefined;
    try {
      engine = await import("./engine.ts");
      if (running.current !== controller || controller.signal.aborted) return undefined;
      const value = await work(engine, controller.signal, (fraction) => {
        if (running.current === controller) setProgress(fraction);
      });
      // Work that was stopped or replaced, but finished anyway, is dropped:
      // only the latest run may show a result. Work that makes something to
      // free, such as an opened image, frees it when its signal is aborted.
      if (running.current !== controller || controller.signal.aborted) return undefined;
      return value;
    } catch (caught) {
      if (running.current !== controller || controller.signal.aborted) return undefined;
      setError(
        caught instanceof ToolError
          ? caught.message
          : engine
            ? engine.errorText(caught)
            : "The image tools couldn't load. Check the connection, reload the page and try again.",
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

  const finish = useCallback((made: ImageResult) => {
    setResult({ ...made, url: URL.createObjectURL(made.blob) });
  }, []);

  const clear = useCallback(() => {
    // Work in flight was asked for before the edit, so its result would no
    // longer match what's on screen, such as a redaction without the area
    // just added: it's stopped, and its value dropped.
    running.current?.abort();
    running.current = undefined;
    setBusy(undefined);
    setProgress(undefined);
    setResult(undefined);
    setError(undefined);
  }, []);

  return { busy, progress, error, result, run, fail, finish, clear };
}

/** Text for files the drop zone turned away. */
export function rejectionText(rejections: readonly FileRejection[]): string {
  if (rejections.some(({ reason }) => reason === "count")) return "Choose one image at a time.";
  if (rejections.some(({ reason }) => reason === "directory"))
    return "Choose an image, not a folder.";
  return "That isn't an image this tool opens. Choose a JPEG, PNG, WebP, GIF, AVIF, HEIC or BMP file.";
}

/**
 * The chosen image, once it has opened: choosing another replaces it, and
 * the one replaced, or left when the tool goes, is freed.
 */
export function useChosenImage(
  work: ImageWork,
): [OpenedImage | undefined, (files: File[]) => void] {
  const [image, setImage] = useState<OpenedImage>();
  const latest = useRef(0);
  const { run } = work;
  useEffect(() => {
    if (!image) return;
    return () => image.close();
  }, [image]);
  useEffect(
    () => () => {
      // An image still opening when the tool goes is freed as it arrives.
      latest.current += 1;
    },
    [],
  );
  const choose = useCallback(
    (files: File[]) => {
      const [file] = files;
      if (!file) return;
      const ticket = ++latest.current;
      setImage(undefined);
      void run("reading", (engine, signal) => engine.openImage(file, signal)).then((opened) => {
        if (!opened) return;
        // One chosen since, or the tool gone, replaces it: free it.
        if (ticket !== latest.current) return opened.close();
        setImage(opened);
      });
    },
    [run],
  );
  return [image, choose];
}

interface ImageDropZoneProps {
  readonly work: ImageWork;
  readonly onFiles: (files: File[]) => void;
}

/** Where a person chooses or drops their image. */
export function ImageDropZone({ work, onFiles }: ImageDropZoneProps) {
  return (
    <FileDropZone
      accept={ACCEPTED_TYPES}
      disabled={work.busy !== undefined}
      buttonLabel="Choose an image"
      hint="or drop an image here"
      onFiles={onFiles}
      onFilesRejected={(rejections) => work.fail(rejectionText(rejections))}
    />
  );
}

/** The chosen file's name, shown only as text, its format and size, and what the new image leaves out. */
export function ChosenImage({ image }: { readonly image: OpenedImage }) {
  const leftOut = metadataText(image.metadata);
  return (
    <>
      <p className="app-file">
        <span className="app-file-name">{image.file.name}</span>{" "}
        <span className="app-file-details">
          {FORMAT_NAMES[image.format]}, {sizeText(image.width, image.height)},{" "}
          {bytesText(image.file.size)}
        </span>
      </p>
      {leftOut && <p className="app-tool-hint">{leftOut}</p>}
    </>
  );
}

interface BitmapCanvasProps {
  readonly bitmap: ImageBitmap;
  readonly label: string;
}

/** A bitmap, drawn on a canvas at its own size and scaled down to fit the page. */
export function BitmapCanvas({ bitmap, label }: BitmapCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    canvas.current?.getContext("2d")?.drawImage(bitmap, 0, 0);
  }, [bitmap]);
  return (
    <canvas
      ref={canvas}
      className="app-image-canvas"
      width={bitmap.width}
      height={bitmap.height}
      role="img"
      aria-label={label}
    />
  );
}

/** The longest side of a result's preview, in pixels. */
const RESULT_PREVIEW_SIZE = 1600;

/** The new image, decoded from the file the person will download, scaled down to preview it. */
function ResultPreview({ result }: { readonly result: KeptResult }) {
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  useEffect(() => {
    let current = true;
    let decoded: ImageBitmap | undefined;
    const scale = Math.min(1, RESULT_PREVIEW_SIZE / Math.max(result.width, result.height));
    createImageBitmap(result.blob, {
      resizeWidth: Math.max(1, Math.round(result.width * scale)),
      resizeHeight: Math.max(1, Math.round(result.height * scale)),
      resizeQuality: "medium",
    })
      .then((made) => {
        decoded = made;
        if (current) setBitmap(made);
        else made.close();
      })
      // The download is what matters; a preview the browser can't decode is left out.
      .catch(() => undefined);
    return () => {
      current = false;
      setBitmap(undefined);
      decoded?.close();
    };
  }, [result]);
  if (!bitmap) return null;
  return <BitmapCanvas bitmap={bitmap} label="The new image" />;
}

/**
 * The work's progress, its error, and the new image and its download once
 * it's done. The status line is always in the page, so screen readers
 * announce what changes in it.
 */
export function WorkStatus({ work }: { readonly work: ImageWork }) {
  const { result } = work;
  return (
    <>
      <div role="status" className="app-tool-status">
        {work.busy === "reading" && "Opening the image…"}
        {work.busy === "building" && "Making the new image…"}
        {result &&
          `Done: ${sizeText(result.width, result.height)}, ${FORMAT_NAMES[result.type]}, ${bytesText(result.blob.size)}${result.note ? `, ${result.note}` : ""}. The new image is ready to download.`}
      </div>
      {work.busy && (
        <ProgressBar
          label={work.busy === "reading" ? "Opening the image" : "Making the new image"}
          {...(work.progress === undefined ? {} : { value: work.progress, max: 1 })}
        />
      )}
      {work.error && (
        <p className="app-tool-error" role="alert">
          {work.error}
        </p>
      )}
      {result && (
        <>
          <p className="app-tool-download">
            <ButtonLink href={result.url} download={result.name} variant="primary">
              Download {result.name}
            </ButtonLink>
          </p>
          <ResultPreview result={result} />
        </>
      )}
    </>
  );
}

const imageEditor = appConfig.editors.find(({ name }) => name === "Image Editor");

/** The way to the full image editor, for anything more. */
export function EditorLink() {
  if (!imageEditor) return null;
  return (
    <p className="app-tool-editor-link">
      Need more? The <a href={imageEditor.url}>{imageEditor.name}</a> also rotates, adjusts colours,
      adds text and drawings, and shows every edit as you make it.
    </p>
  );
}
