import {
  checkFileLimits,
  createImageEngine,
  createImageProcessor,
  createImageReducer,
  createPlan,
  type ImageCommand,
  type ImageEngine,
  type ImageExportFormat,
  type ImageFormat,
  type ImageMetadataPresence,
  type ImageProcessor,
  imageLimits,
  imageMessages,
  isImageError,
} from "@hussmartinez/image-sdk";
import { createMessages } from "@hussmartinez/sdk-core";
import { keptType, type OutputType } from "./files.ts";

/**
 * The image tools' use of image-sdk's headless core, without its editor:
 * the engine probes and decodes a file in a worker, and the processor
 * renders a plan of the edits there and encodes it with the browser's
 * encoder. The worker loads from the site's own origin (`sdk-assets.ts`),
 * and only when a file is first chosen: the tools import this module when
 * they need it, never at render.
 *
 * An export carries no metadata from the file: the plan keeps none, and the
 * processor never writes a location, a camera's details, timestamps or a
 * thumbnail.
 */

const policy = imageLimits.resolve();
const messages = createMessages(imageMessages, { locale: "en" });

/** The longest side of the preview the tools draw, in pixels. */
const PREVIEW_SIZE = 1600;

let engine: ImageEngine | undefined;
let processor: ImageProcessor | undefined;
let opened = 0;

/** An image a person chose, decoded upright in the SDK's worker. */
export interface OpenedImage {
  readonly file: File;
  /** The source's id in the engine. */
  readonly id: string;
  readonly format: ImageFormat;
  /** Its upright size, in pixels: the size crops and redactions are measured in. */
  readonly width: number;
  readonly height: number;
  /** Which kinds of metadata the file carries, never their values. */
  readonly metadata: ImageMetadataPresence;
  /** A smaller rendering of it, upright, for the page to draw. */
  readonly preview: ImageBitmap;
  /** Frees its pixels in the worker, and its preview. */
  close(): void;
}

function ready(): { engine: ImageEngine; processor: ImageProcessor } {
  engine ??= createImageEngine({ assetsUrl: __IMAGE_SDK_ASSETS_URL__ });
  processor ??= createImageProcessor(engine);
  return { engine, processor };
}

/**
 * A worker that crashed or was lost leaves the engine unusable (the SDK's
 * ADR 0008): the next file starts a new one.
 */
function forgetEngineAfter(error: unknown): void {
  if (
    isImageError(error, "WORKER_TERMINATED") ||
    isImageError(error, "WORKER_CRASHED") ||
    isImageError(error, "WORKER_START_FAILED")
  ) {
    const lost = { engine, processor };
    engine = undefined;
    processor = undefined;
    void lost.processor?.destroy().catch(() => undefined);
    void lost.engine?.destroy().catch(() => undefined);
  }
}

/**
 * Opens a file: checks it against the SDK's limits before anything decodes
 * it, decodes it upright, and renders its preview. An animation opens as
 * its first frame.
 */
export async function openImage(file: File, signal?: AbortSignal): Promise<OpenedImage> {
  const { engine } = ready();
  const options = signal ? { signal } : {};
  const id = `image-${++opened}`;
  let registered = false;
  try {
    policy.check("maxFileSize", file.size);
    const probe = await engine.probe(file, options);
    checkFileLimits(policy, file.size, probe, "first");
    const source = await engine.register(id, file, probe, { ...options, filePolicy: policy });
    registered = true;
    const preview = await engine.thumbnail(id, PREVIEW_SIZE, options);
    if (signal?.aborted) {
      // Stopped just as it finished: nobody will take the image, so free it.
      preview.close();
      signal.throwIfAborted();
    }
    return {
      file,
      id,
      format: source.format,
      width: source.width,
      height: source.height,
      metadata: probe.metadata,
      // The engine's thumbnail is an ImageBitmap in the browser.
      preview: preview as ImageBitmap,
      close: () => {
        preview.close();
        void engine.release(id).catch(() => undefined);
      },
    };
  } catch (error) {
    if (registered) void engine.release(id).catch(() => undefined);
    forgetEngineAfter(error);
    throw error;
  }
}

/**
 * Renders the image with the edits given, such as a crop, a size or
 * redactions, and encodes it. The SDK's reducer checks each edit, so one
 * that doesn't fit the image fails with its error, never silently
 * corrected. The output's size is checked against the SDK's limits before
 * anything is drawn.
 *
 * @param onProgress - The fraction done, from 0 to 1.
 */
export async function exportImage(
  image: OpenedImage,
  commands: readonly ImageCommand[],
  format: ImageExportFormat,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const { processor } = ready();
  const reduce = createImageReducer((id) =>
    id === image.id ? { width: image.width, height: image.height } : undefined,
  );
  const plan = commands.reduce(
    (current, command) => reduce(current, command).state,
    createPlan(image.id),
  );
  try {
    return await processor.export(
      { plan, format },
      { filePolicy: policy, onProgress, ...(signal ? { signal } : {}) },
    );
  } catch (error) {
    forgetEngineAfter(error);
    throw error;
  }
}

/**
 * What to tell a person when an image can't be opened or made: the SDK's
 * text for its error code, never the error's own message, which may hold
 * text from the file.
 */
export function errorText(error: unknown): string {
  return messages.error(error);
}

/** Whether this browser can't write the format asked for, such as WebP in Safari. */
export function isUnsupportedOutput(error: unknown): boolean {
  return isImageError(error, "UNSUPPORTED_FORMAT");
}

/** An image made in the format of the one it came from, as far as this browser can write it. */
export interface KeptFormatImage {
  readonly blob: Blob;
  readonly type: OutputType;
  /** Whether it's a PNG because this browser can't write the original's WebP. */
  readonly fellBack: boolean;
}

/**
 * Exports in the image's own format, for the tools that don't convert: see
 * `keptType`. A browser that can't write WebP, such as Safari, gets a PNG,
 * which loses nothing.
 */
export async function exportInKeptFormat(
  image: OpenedImage,
  commands: readonly ImageCommand[],
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<KeptFormatImage> {
  const type = keptType(image.format);
  try {
    const blob = await exportImage(image, commands, { type }, onProgress, signal);
    return { blob, type, fellBack: false };
  } catch (error) {
    if (type !== "webp" || !isUnsupportedOutput(error)) throw error;
    const blob = await exportImage(image, commands, { type: "png" }, onProgress, signal);
    return { blob, type: "png", fellBack: true };
  }
}
