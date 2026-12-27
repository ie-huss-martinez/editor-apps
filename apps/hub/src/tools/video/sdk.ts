import { createMessages, withProcessingTime } from "@hussmartinez/sdk-core";
import {
  type AudioTrackProbe,
  checkProbe,
  createVideoEngine,
  createVideoProcessor,
  createVideoSession,
  type FrameRate,
  isVideoError,
  planFrames,
  rotateSize,
  type VideoCommand,
  type VideoContainer,
  type VideoEngine,
  type VideoExportContainer,
  type VideoPlan,
  type VideoProcessor,
  type VideoSession,
  type VideoTransform,
  videoLimits,
  videoMessages,
} from "@hussmartinez/video-sdk";
import {
  codecName,
  type ExportSettings,
  exportContainer,
  TOO_SHORT_TEXT,
  tooShort,
} from "./files.ts";

/**
 * The video tools' use of video-sdk's headless core, without its editor: a
 * session opens a video through the engine, which checks and probes it in
 * its media worker, takes the edits as commands, and exports it through
 * the processor, which decodes, composes and encodes every frame again in
 * its export worker, with WebCodecs. Both workers load from the site's own
 * origin (`sdk-assets.ts`), and only when a file is first chosen: the tools
 * import this module when they need it, never at render.
 *
 * The session checks every file against the SDK's limits before anything
 * decodes it, and every edit and the output against them too. An export
 * carries nothing from the file but its frames and sound: no metadata, no
 * location, no device.
 */

const policy = videoLimits.resolve();
const messages = createMessages(videoMessages, { locale: "en" });

let engine: VideoEngine | undefined;
let processor: VideoProcessor | undefined;

/** The tools' one engine, started on first use and kept for the page's life. */
function theEngine(): VideoEngine {
  engine ??= createVideoEngine({ assetsUrl: __VIDEO_SDK_ASSETS_URL__ });
  return engine;
}

/**
 * A new session on the tools' one engine and processor. Their workers stop
 * when idle and start again on the next call, so they're kept for the
 * page's life.
 */
function newSession(): VideoSession {
  processor ??= createVideoProcessor({
    engine: theEngine(),
    filePolicy: policy,
    assetsUrl: __VIDEO_SDK_ASSETS_URL__,
  });
  return createVideoSession({ engine: theEngine(), processor });
}

/** A file that failed, named, so the tool says which of several it was. */
class FileFailure extends Error {
  constructor(
    readonly fileName: string,
    override readonly cause: unknown,
  ) {
    super("A file couldn't be opened.");
  }
}

/**
 * A video shorter than the SDK measures rightly (`files.ts`, `tooShort`):
 * refused, rather than made into a file at a lower frame rate, with frames
 * dropped.
 */
class TooShort extends Error {
  constructor() {
    super(TOO_SHORT_TEXT);
  }
}

/** A video a person chose, open in a session of its own, ready to edit and export. */
export interface OpenedVideo {
  readonly file: File;
  readonly container: VideoContainer;
  /** The picture's size as it's shown, after the rotation the file asks for. */
  readonly width: number;
  readonly height: number;
  /** The output's frame rate, which every position is a whole number of frames of. */
  readonly frameRate: FrameRate;
  /** Its length, in output frames. */
  readonly frames: number;
  /** The picture's codec, as a WebCodecs codec string. */
  readonly videoCodec: string;
  /** Its sound, or `null` when it has none this browser plays. */
  readonly audio: AudioTrackProbe | null;
  /** What the person should know though it opened, such as that its sound won't play here, as text. */
  readonly warnings: readonly string[];
  /** Closes it, and frees what it holds. */
  close(): void;
  /** @internal The session that holds it. */
  readonly session: VideoSession;
  /** @internal Its one clip's key, which edits name. */
  readonly clipKey: string;
  /** @internal Its one clip's transform, as it opened. */
  readonly transform: VideoTransform;
  /** @internal The plan's output, as it opened. */
  readonly output: VideoPlan["output"];
}

/** Frames a second, from an exact rate. */
export function framesPerSecond(rate: FrameRate): number {
  return rate.num / rate.den;
}

/**
 * Opens a file in a session of its own: checks it against the SDK's
 * limits, probes it, and opens it, decoding its first frame to prove the
 * browser can. One shorter than a second is refused (`TooShort`).
 */
export async function openVideo(file: File, signal?: AbortSignal): Promise<OpenedVideo> {
  const session = newSession();
  try {
    const source = await session.open(file, signal ? { signal } : {});
    const { plan, warnings } = session.getSnapshot();
    const clip = plan?.clips[0];
    if (!plan || !clip) throw new Error("The session opened no video.");
    if (tooShort(source.duration)) throw new TooShort();
    return {
      file,
      container: source.container,
      width: plan.output.width,
      height: plan.output.height,
      frameRate: plan.output.frameRate,
      frames: planFrames(plan),
      videoCodec: source.video.codec,
      audio: source.audio,
      warnings: warnings.map((warning) => messages.warning(warning)),
      close: () => void session.destroy(),
      session,
      clipKey: clip.key,
      transform: clip.transform,
      output: plan.output,
    };
  } catch (error) {
    void session.destroy();
    throw error;
  }
}

/** A file a tool made. */
export interface MadeVideo {
  readonly blob: Blob;
  /** The container the browser could write, which may differ from the one asked for. */
  readonly container: VideoExportContainer;
  readonly size: number;
}

/**
 * Exports a video with the edits given, such as a range to delete or a
 * turn, in the container and at the quality chosen, with its sound or
 * without. The edits apply to this export only: the video is left as it
 * opened, so the next export starts from it again. The SDK's reducer and
 * the session check each edit, and the output, against the limits, so one
 * that doesn't fit fails with its error, never silently corrected.
 *
 * @param onProgress - The fraction done, from 0 to 1.
 */
export async function exportVideo(
  video: OpenedVideo,
  commands: readonly VideoCommand[],
  settings: ExportSettings & { readonly audio?: "include" | "omit" },
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<MadeVideo> {
  const { session } = video;
  if (commands.length > 0) session.execute(commands);
  // The export takes the plan as it is when it starts, so the edits are
  // undone at once, whatever happens to the export.
  const asked = exportContainer(settings.container);
  let exporting: ReturnType<VideoSession["export"]>;
  try {
    exporting = session.export({
      ...(asked === undefined ? {} : { container: asked }),
      quality: settings.quality,
      audio: settings.audio ?? "include",
      onProgress,
      ...(signal ? { signal } : {}),
    });
  } finally {
    if (commands.length > 0) session.undo();
  }
  const { blob, container, size } = await exporting;
  return { blob, container, size };
}

/** What the probe learned about a file to join, before anything decodes it. */
export interface ProbedVideo {
  readonly file: File;
  readonly container: VideoContainer;
  /** Its length, in seconds. */
  readonly seconds: number;
  /** The picture's size as it's shown, after the rotation the file asks for. */
  readonly width: number;
  readonly height: number;
  readonly videoCodec: string;
  readonly hasAudio: boolean;
  /** What the person should know about it, as text. */
  readonly warnings: readonly string[];
}

/**
 * Reads a file's structure, to check it's a video the SDK opens, within
 * its limits, and how long it is, without decoding it. The probe runs
 * under the SDK's processing time, as opening a file does, so a file built
 * to take forever to walk is stopped with the SDK's error. One shorter
 * than a second is refused (`TooShort`): any listed video may be moved
 * first, where it would set the join's frame rate.
 */
export async function probeVideo(file: File, signal?: AbortSignal): Promise<ProbedVideo> {
  try {
    const probe = await withProcessingTime(
      policy,
      (timed) => theEngine().probe(file, { filePolicy: policy, signal: timed }),
      signal ? { signal } : {},
    );
    const warnings = checkProbe(policy, probe);
    if (tooShort(probe.duration)) throw new TooShort();
    const shown = rotateSize(
      { width: probe.video.displayWidth, height: probe.video.displayHeight },
      probe.video.rotation,
    );
    return {
      file,
      container: probe.container,
      seconds: probe.duration / 1_000_000,
      width: shown.width,
      height: shown.height,
      videoCodec: probe.video.codec,
      hasAudio: probe.audio !== null,
      warnings: warnings.map((warning) => messages.warning(warning)),
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new FileFailure(file.name, error);
  }
}

/** Checks how many files a tool is given at once. */
export function checkFileCount(count: number): void {
  policy.check("maxFiles", count);
}

/** A file several were joined into. */
export interface JoinedVideo extends MadeVideo {
  /** Its length, in seconds. */
  readonly seconds: number;
  /**
   * What the person should know about it, such as a file whose sound
   * didn't play here, as text: each file's own named by the file.
   */
  readonly warnings: readonly string[];
}

/** The share of a join's progress its inserts take: the export is most of the work. */
const INSERTING = 0.1;

/**
 * Joins files end to end, in the order given, into one: the first sets the
 * picture's size, the frame rate and the sound's layout, and each of the
 * others goes where the last ends, fitted inside that size with bars where
 * its shape differs. Nothing overlaps.
 *
 * @param onProgress - The fraction done, from 0 to 1, over opening every
 *   file and the export.
 */
export async function joinVideos(
  files: readonly File[],
  settings: ExportSettings,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<JoinedVideo> {
  checkFileCount(files.length);
  const session = newSession();
  // The session's warnings are the last insert's only, so they're read
  // after each, as text, once each, in the order the files came.
  const warnings = new Set<string>();
  try {
    for (const [index, file] of files.entries()) {
      try {
        const info = await session.insert(file, signal ? { signal } : {});
        if (tooShort(info.duration)) throw new TooShort();
        for (const warning of session.getSnapshot().warnings) {
          const text = messages.warning(warning);
          warnings.add(warning.source === info.id ? `${file.name}: ${text}` : text);
        }
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new FileFailure(file.name, error);
      }
      onProgress((INSERTING * (index + 1)) / files.length);
    }
    const { plan } = session.getSnapshot();
    const asked = exportContainer(settings.container);
    const { blob, container, size } = await session.export({
      ...(asked === undefined ? {} : { container: asked }),
      quality: settings.quality,
      onProgress: (fraction) => onProgress(INSERTING + (1 - INSERTING) * fraction),
      ...(signal ? { signal } : {}),
    });
    return {
      blob,
      container,
      size,
      seconds: plan ? planFrames(plan) / framesPerSecond(plan.output.frameRate) : 0,
      warnings: [...warnings],
    };
  } finally {
    void session.destroy();
  }
}

/**
 * What to tell a person when a video can't be opened or made: the SDK's
 * text for its error code, never the error's own message, which may hold
 * text from the file. When the browser lacks a codec, it says which, by a
 * name the page knows, never by text from the file. A file that failed
 * among several is named, as text.
 */
export function errorText(error: unknown): string {
  if (error instanceof FileFailure) return `${error.fileName}: ${errorText(error.cause)}`;
  if (error instanceof TooShort) return TOO_SHORT_TEXT;
  const text = messages.error(error);
  if (isVideoError(error, "UNSUPPORTED_CODEC") || isVideoError(error, "DECODE_FAILED")) {
    const codec = error.details?.["codec"];
    const name = typeof codec === "string" ? codecName(codec) : undefined;
    if (name) return `This uses ${name}. ${text}`;
  }
  return text;
}
