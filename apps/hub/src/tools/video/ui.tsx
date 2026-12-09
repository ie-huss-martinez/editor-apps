import {
  Button,
  ButtonLink,
  FileDropZone,
  type FileRejection,
  ProgressBar,
  SegmentedControl,
} from "@hussmartinez/ui/react";
import type { VideoExportContainer } from "@hussmartinez/video-sdk";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { appConfig } from "../../app.config.ts";
import { durationText, formatTime } from "../audio/time.ts";
import {
  ACCEPTED_TYPES,
  CONTAINERS,
  codecName,
  containerText,
  type ExportSettings,
  fileSizeText,
  frameRateText,
  LIMITS,
  QUALITIES,
  sizeText,
} from "./files.ts";
import type { OpenedVideo } from "./sdk.ts";

/**
 * What the video tools share on screen: choosing videos, what this browser
 * can do with them, the work's progress, its cancelling and its errors, the
 * container and quality to save, the download, and the way to the video
 * editor.
 *
 * Nothing here touches the browser while rendering, so each tool renders to
 * HTML at build time and hydrates to the same markup. The SDK loads only
 * when a file is chosen.
 *
 * Nothing plays: the tools make a file, and the policy's `media-src` stays
 * closed.
 */

type Sdk = typeof import("./sdk.ts");

/** A video a tool made, ready to download. */
export interface VideoResult {
  readonly blob: Blob;
  readonly name: string;
  readonly seconds: number;
  /** The container the browser wrote, and the one the person asked for. */
  readonly container: VideoExportContainer;
  readonly asked: VideoExportContainer;
  readonly size: number;
  /** What the person should know about it, as text. */
  readonly notes?: readonly string[];
}

/** A result, with the object URL it's downloaded from while it's shown. */
interface KeptResult extends VideoResult {
  readonly url: string;
}

type Busy = "reading" | "building";

export interface VideoWork {
  /** What's running: reading the chosen files, or making the new one. */
  readonly busy: Busy | undefined;
  /** The work's fraction done, from 0 to 1, once it's reported. */
  readonly progress: number | undefined;
  readonly error: string | undefined;
  /** Whether the person stopped the last work. */
  readonly cancelled: boolean;
  readonly result: KeptResult | undefined;
  /**
   * Runs work with the SDK, stopping any that's running, and clearing the
   * last result and error. Resolves to the work's value, or `undefined` if
   * it failed, which `error` then says, or was stopped or replaced.
   */
  run<Value>(
    kind: Busy,
    work: (sdk: Sdk, signal: AbortSignal, onProgress: (fraction: number) => void) => Promise<Value>,
  ): Promise<Value | undefined>;
  /** Stops the work that's running. Whatever it would have given is dropped. */
  cancel(): void;
  /** Shows an error that isn't the SDK's, such as a time that doesn't read. */
  fail(error: string): void;
  /** Keeps a video the work made, for download, in place of the last. */
  finish(result: VideoResult): void;
  /**
   * Stops any work that's running, and forgets the last result and error,
   * such as when the edits or the files change: work asked for before the
   * change would no longer make what the screen shows.
   */
  clear(): void;
  /** The drop zone's button, where focus goes when what had it is gone. */
  readonly chooser: RefObject<HTMLButtonElement | null>;
}

/**
 * An error a tool words itself. `run` shows its message as it is, as text.
 */
export class ToolError extends Error {}

/** The state of a tool's work with the SDK. Work still running stops when the tool goes. */
export function useVideoWork(): VideoWork {
  const [busy, setBusy] = useState<Busy>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<KeptResult>();
  const running = useRef<AbortController>(undefined);
  const chooser = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      running.current?.abort();
    };
  }, []);
  // A result's URL is freed once another replaces it, or the tool goes.
  useEffect(() => {
    if (!result) return;
    return () => URL.revokeObjectURL(result.url);
  }, [result]);

  const run: VideoWork["run"] = useCallback(async (kind, work) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setBusy(kind);
    setProgress(undefined);
    setError(undefined);
    setCancelled(false);
    setResult(undefined);
    // Whether this run is still the one the tool wants: not stopped,
    // replaced, cleared or left behind by the tool going. Checked after
    // every wait, so a stale run never starts its work or shows a result.
    const current = () => running.current === controller && !controller.signal.aborted;
    let sdk: Sdk | undefined;
    try {
      sdk = await import("./sdk.ts");
      if (!current()) return undefined;
      const value = await work(sdk, controller.signal, (fraction) => {
        if (current()) setProgress(fraction);
      });
      // Work stopped or replaced while it ran gives nothing, even if it
      // finished. Work that made something to free, such as an opened
      // video, frees it when its signal is aborted.
      return current() ? value : undefined;
    } catch (caught) {
      if (!current()) return undefined;
      setError(
        caught instanceof ToolError
          ? caught.message
          : sdk
            ? sdk.errorText(caught)
            : "The video tools couldn't load. Check the connection, reload the page and try again.",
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

  const stop = useCallback(() => {
    const controller = running.current;
    if (!controller) return false;
    running.current = undefined;
    controller.abort();
    setBusy(undefined);
    setProgress(undefined);
    return true;
  }, []);

  const cancel = useCallback(() => {
    if (stop()) setCancelled(true);
  }, [stop]);

  const fail = useCallback((message: string) => {
    setResult(undefined);
    setCancelled(false);
    setError(message);
  }, []);

  const finish = useCallback((made: VideoResult) => {
    // No URL once the tool has gone: nothing would free it.
    if (!mounted.current) return;
    setResult({ ...made, url: URL.createObjectURL(made.blob) });
  }, []);

  const clear = useCallback(() => {
    stop();
    setResult(undefined);
    setError(undefined);
    setCancelled(false);
  }, [stop]);

  return { busy, progress, error, cancelled, result, run, cancel, fail, finish, clear, chooser };
}

/** Text for files the drop zone turned away. */
export function rejectionText(rejections: readonly FileRejection[]): string {
  if (rejections.some(({ reason }) => reason === "count")) return "Choose one video at a time.";
  if (rejections.some(({ reason }) => reason === "directory"))
    return "Choose video files, not a folder.";
  return "That isn't a video this tool opens. Choose an MP4, MOV, WebM, MKV or DAV file.";
}

/** What this browser offers the tools, once the page has asked it. */
export interface BrowserSupport {
  /** WebCodecs' decoders and encoders, which the SDK reads and writes every frame with. */
  readonly webCodecs: boolean;
  /**
   * Whether it encodes H.264, for MP4; AAC, for MP4's sound; VP9 or VP8,
   * for WebM; and Opus, WebM's sound and MP4's other: `undefined` if it
   * won't say.
   */
  readonly h264: boolean | undefined;
  readonly aac: boolean | undefined;
  readonly vp: boolean | undefined;
  readonly opus: boolean | undefined;
}

const WEB_CODECS = ["VideoDecoder", "VideoEncoder", "AudioDecoder", "AudioEncoder"] as const;

/** Whether the browser says it encodes a configuration, or `undefined` if it won't say. */
async function encodes(ask: () => Promise<{ supported?: boolean }>): Promise<boolean | undefined> {
  try {
    return (await ask()).supported === true;
  } catch {
    return undefined;
  }
}

/** Asks this browser what it can do: the SDK asks again, itself, before every export. */
async function browserSupport(): Promise<BrowserSupport> {
  if (!WEB_CODECS.every((name) => name in globalThis) || !("Worker" in globalThis)) {
    return { webCodecs: false, h264: false, aac: false, vp: false, opus: false };
  }
  const picture = (codec: string) =>
    encodes(() =>
      VideoEncoder.isConfigSupported({
        codec,
        width: 1280,
        height: 720,
        bitrate: 2_000_000,
        framerate: 30,
      }),
    );
  const sound = (codec: string) =>
    encodes(() =>
      AudioEncoder.isConfigSupported({
        codec,
        sampleRate: 48_000,
        numberOfChannels: 2,
        bitrate: 128_000,
      }),
    );
  const [h264, vp9, vp8, aac, opus] = await Promise.all([
    picture("avc1.42001f"),
    picture("vp09.00.10.08"),
    picture("vp8"),
    sound("mp4a.40.2"),
    sound("opus"),
  ]);
  const vp =
    vp9 === true || vp8 === true ? true : vp9 === false && vp8 === false ? false : undefined;
  return { webCodecs: true, h264, aac, vp, opus };
}

/** What this browser can do, asked once the tool is in the browser; `undefined` until then. */
function useBrowserSupport(): BrowserSupport | undefined {
  const [support, setSupport] = useState<BrowserSupport>();
  useEffect(() => {
    let current = true;
    void browserSupport().then((found) => {
      if (current) setSupport(found);
    });
    return () => {
      current = false;
    };
  }, []);
  return support;
}

/**
 * The line on what this browser saves, with sound or, for a tool that
 * saves none, without. MP4 is asked of the SDK as "MP4 where the browser
 * can, and WebM otherwise", so without H.264 it saves WebM; WebM is asked
 * by name, so without its encoders it fails, and the page says so first.
 */
export function supportText(support: BrowserSupport, withSound = true): string {
  const webm =
    support.vp === false || (withSound && support.opus === false)
      ? false
      : support.vp && (!withSound || support.opus);
  if (support.h264 === false && webm === false) {
    return "This browser can't make videos: it has neither MP4's H.264 encoder nor WebM's.";
  }
  if (support.h264 === false) {
    return "In this browser: WebM only. It has no H.264 encoder, so it saves WebM even when MP4 is chosen.";
  }
  if (webm === false) {
    return "In this browser: MP4 only. It lacks an encoder WebM needs, so saving WebM fails.";
  }
  if (!withSound) {
    return support.h264 && webm
      ? "In this browser: MP4 or WebM."
      : "In this browser: MP4 or WebM, as its encoders allow.";
  }
  if (support.aac === false) {
    return "In this browser: MP4 with Opus sound, as it has no AAC encoder, or WebM. A few older players can't play Opus in an MP4.";
  }
  if (support.h264 && support.aac && webm) return "In this browser: MP4, with AAC sound, or WebM.";
  return "In this browser: MP4 or WebM, as its encoders allow.";
}

interface VideoDropZoneProps {
  readonly work: VideoWork;
  readonly multiple?: boolean;
  /** Whether to say what the tools open and how they work: before anything is chosen. */
  readonly hints: boolean;
  readonly onFiles: (files: File[]) => void;
}

/**
 * Where a person chooses or drops their videos, with what the tools open
 * and save. Without WebCodecs, nothing can be chosen, and the page says
 * why.
 */
export function VideoDropZone({ work, multiple = false, hints, onFiles }: VideoDropZoneProps) {
  const support = useBrowserSupport();
  const unsupported = support?.webCodecs === false;
  return (
    <>
      <FileDropZone
        accept={ACCEPTED_TYPES}
        multiple={multiple}
        disabled={work.busy !== undefined || unsupported}
        buttonLabel={multiple ? "Choose videos" : "Choose a video"}
        hint={multiple ? "or drop video files here" : "or drop a video file here"}
        onFiles={onFiles}
        onFilesRejected={(rejections) => work.fail(rejectionText(rejections))}
        buttonRef={work.chooser}
      />
      {unsupported && (
        <p className="app-tool-error" data-browser-support="">
          This browser can't make videos: it lacks WebCodecs, which these tools use to read and
          write every frame. Try a recent Chrome, Edge, Firefox or Safari.
        </p>
      )}
      {hints && (
        <>
          <p className="app-tool-hint">
            Opens MP4, MOV, WebM and Matroska videos, and DAV recordings from Dahua recorders, from
            one second to {LIMITS.duration.text} long, up to {LIMITS.fileSize.text},{" "}
            {LIMITS.framePixels.text} and {LIMITS.frameRate.text}
            {multiple && `, and up to ${LIMITS.files.text} videos at once`}. Pictures in H.264, VP8,
            VP9 and AV1 open in most browsers, and HEVC only in those that decode it. Saves MP4,
            with H.264 and AAC or Opus sound, or WebM, with VP9 or VP8 and Opus.
          </p>
          <p className="app-tool-hint">
            Every frame is decoded and encoded again on this device, so a long or large video takes
            a while and needs a lot of memory. Keep this tab open until it's done.
          </p>
        </>
      )}
    </>
  );
}

/**
 * The chosen video, once it has opened: choosing another replaces it, and
 * the one replaced, removed, or left when the tool goes, is closed.
 * `remove` stops any work and forgets the video.
 */
export function useChosenVideo(
  work: VideoWork,
): [OpenedVideo | undefined, (files: File[]) => void, () => void] {
  const [video, setVideo] = useState<OpenedVideo>();
  const latest = useRef(0);
  const { run, clear, chooser } = work;
  // Set when the video is removed: the controls that had focus are gone, so
  // focus goes to the drop zone's button once it's enabled again.
  const removed = useRef(false);
  useEffect(() => {
    if (video || !removed.current) return;
    removed.current = false;
    chooser.current?.focus();
  });
  useEffect(() => {
    if (!video) return;
    return () => video.close();
  }, [video]);
  useEffect(
    () => () => {
      // A video still opening when the tool goes is closed as it arrives.
      latest.current += 1;
    },
    [],
  );
  const choose = useCallback(
    (files: File[]) => {
      const [file] = files;
      if (!file) return;
      const ticket = ++latest.current;
      setVideo(undefined);
      void run("reading", async (sdk, signal) => {
        const opened = await sdk.openVideo(file, signal);
        // Stopped as it finished: `run` drops it, so it's closed here.
        if (signal.aborted) {
          opened.close();
          return undefined;
        }
        return opened;
      }).then((opened) => {
        if (!opened) return;
        // One chosen since, removed, or the tool gone, replaces it: close it.
        if (ticket !== latest.current) return opened.close();
        setVideo(opened);
      });
    },
    [run],
  );
  const remove = useCallback(() => {
    latest.current += 1;
    removed.current = true;
    clear();
    setVideo(undefined);
  }, [clear]);
  return [video, choose, remove];
}

/** The chosen file's name, shown only as text, its length and format, and anything the SDK warns of. */
export function ChosenVideo({ video }: { readonly video: OpenedVideo }) {
  const fps = video.frameRate.num / video.frameRate.den;
  const codec = codecName(video.videoCodec) ?? "video";
  const sound = video.audio ? (codecName(video.audio.codec) ?? "sound") : "no sound";
  return (
    <>
      <p className="app-file">
        <span className="app-file-name">{video.file.name}</span>{" "}
        <span className="app-file-details">
          {formatTime(video.frames / fps)}, {sizeText(video.width, video.height)},{" "}
          {frameRateText(fps)} fps, {codec}, {sound}
        </span>
      </p>
      {video.warnings.map((warning) => (
        <p key={warning} className="app-tool-hint">
          {warning}
        </p>
      ))}
    </>
  );
}

interface ExportSettingsControlProps {
  readonly value: ExportSettings;
  readonly disabled: boolean;
  readonly onValueChange: (value: ExportSettings) => void;
  /** Whether the file saved has sound, which the line on this browser then speaks of. Defaults to `true`. */
  readonly withSound?: boolean;
}

/** The container and quality to save, which can't change while a file is being made. */
export function ExportSettingsControl({
  value,
  disabled,
  onValueChange,
  withSound = true,
}: ExportSettingsControlProps) {
  const support = useBrowserSupport();
  return (
    <>
      <SegmentedControl
        label="Save as"
        value={value.container}
        onValueChange={(container) => onValueChange({ ...value, container })}
        options={CONTAINERS.map((option) => ({ ...option, disabled }))}
      />
      {support?.webCodecs && (
        <p className="app-tool-hint" data-browser-support="">
          {supportText(support, withSound)}
        </p>
      )}
      <SegmentedControl
        label="Quality"
        value={value.quality}
        onValueChange={(quality) => onValueChange({ ...value, quality })}
        options={QUALITIES.map((option) => ({ ...option, disabled }))}
      />
    </>
  );
}

/**
 * Whether keyboard focus has nowhere useful to be: on the page itself, or
 * on a control that's just been disabled or taken away, which browsers
 * leave focused until they next draw the page.
 */
export function focusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected || active.matches(":disabled");
}

/**
 * Keeps keyboard focus in the tool as its controls come and go (WCAG
 * 2.4.3): when the button that started the work is disabled, focus moves
 * to Cancel, and when Cancel goes, to the download, the error, or, once
 * stopped or once the chosen files have been read, the drop zone's button,
 * which started the reading. Focus the person put elsewhere is left where
 * it is.
 */
function useFocusFollowsWork(
  work: VideoWork,
  cancelButton: RefObject<HTMLButtonElement | null>,
  download: RefObject<HTMLAnchorElement | null>,
  error: RefObject<HTMLParagraphElement | null>,
): void {
  const { busy, result, cancelled, chooser } = work;
  const failed = work.error !== undefined;
  // What ran when this last drew, so focus moves when work ends, never on
  // the page's first draw, when it's rightly on the page itself.
  const ran = useRef<Busy>(undefined);
  useEffect(() => {
    const ended = ran.current !== undefined && busy === undefined;
    ran.current = busy;
    if (!focusLost()) return;
    if (busy) cancelButton.current?.focus();
    else if (result) download.current?.focus();
    else if (failed) error.current?.focus();
    else if (cancelled || ended) chooser.current?.focus();
  }, [busy, result, failed, cancelled, cancelButton, download, error, chooser]);
}

/**
 * The work's progress, with a way to stop it, its error, and the download
 * once it's done. The status line is always in the page, so screen readers
 * announce what changes in it.
 */
export function WorkStatus({ work }: { readonly work: VideoWork }) {
  const { result } = work;
  const cancelButton = useRef<HTMLButtonElement>(null);
  const download = useRef<HTMLAnchorElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  useFocusFollowsWork(work, cancelButton, download, error);
  const label = work.busy === "reading" ? "Reading the video" : "Making the new video";
  return (
    <>
      <div role="status" className="app-tool-status">
        {work.busy && `${label}…`}
        {work.cancelled && "Stopped."}
        {result &&
          `Done: ${durationText(result.seconds)} of ${containerText(result.container)}, ${fileSizeText(result.size)}. The new file is ready to download.`}
      </div>
      {work.busy && (
        <div className="app-tool-progress">
          <ProgressBar
            label={label}
            {...(work.progress === undefined ? {} : { value: work.progress, max: 1 })}
          />
          <Button ref={cancelButton} onClick={work.cancel}>
            Cancel
          </Button>
        </div>
      )}
      {work.error && (
        <p ref={error} className="app-tool-error" role="alert" tabIndex={-1}>
          {work.error}
        </p>
      )}
      {result && (
        <>
          {result.container !== result.asked && (
            <p className="app-tool-hint">
              This browser couldn't write {containerText(result.asked)}, so the new file is{" "}
              {containerText(result.container)}.
            </p>
          )}
          {result.notes?.map((note) => (
            <p key={note} className="app-tool-hint">
              {note}
            </p>
          ))}
          <p className="app-tool-download">
            <ButtonLink ref={download} href={result.url} download={result.name} variant="primary">
              Download {result.name}
            </ButtonLink>
          </p>
        </>
      )}
    </>
  );
}

const videoEditor = appConfig.editors.find(({ name }) => name === "Video Editor");

/** The way to the full video editor, for anything more. */
export function EditorLink() {
  if (!videoEditor) return null;
  return (
    <p className="app-tool-editor-link">
      Need more? The <a href={videoEditor.url}>{videoEditor.name}</a> also splits, arranges and
      crops clips, sets their volume and fades, and plays every edit as you make it.
    </p>
  );
}
