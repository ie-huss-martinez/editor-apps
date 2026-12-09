import type { AudioSampleFormat } from "@hussmartinez/audio-sdk";
import {
  Button,
  ButtonLink,
  FileDropZone,
  type FileRejection,
  ProgressBar,
  SegmentedControl,
} from "@hussmartinez/ui/react";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { appConfig } from "../../app.config.ts";
import { ACCEPTED_TYPES, CODEC_NAMES, channelsText, SAMPLE_FORMATS, wavText } from "./files.ts";
import type { OpenedRecording } from "./sdk.ts";
import { durationText, formatTime } from "./time.ts";

/**
 * What the audio tools share on screen: choosing recordings, the work's
 * progress, its cancelling and its errors, the WAV's sample format, the
 * download, and the way to the audio editor.
 *
 * Nothing here touches the browser while rendering, so each tool renders to
 * HTML at build time and hydrates to the same markup. The SDK loads only
 * when a file is chosen.
 *
 * Nothing plays: the tools make a file, and the policy's `media-src` stays
 * closed.
 */

type Sdk = typeof import("./sdk.ts");

/** A WAV a tool made, ready to download. */
export interface AudioResult {
  readonly blob: Blob;
  readonly name: string;
  readonly seconds: number;
  readonly sampleFormat: AudioSampleFormat;
}

/** A result, with the object URL it's downloaded from while it's shown. */
interface KeptResult extends AudioResult {
  readonly url: string;
}

type Busy = "reading" | "building";

export interface AudioWork {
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
   * it failed, which `error` then says, or was stopped.
   */
  run<Value>(
    kind: Busy,
    work: (sdk: Sdk, signal: AbortSignal, onProgress: (fraction: number) => void) => Promise<Value>,
  ): Promise<Value | undefined>;
  /**
   * Stops the work that's running, at the person's request. Whatever it
   * would have given is dropped, and focus moves to the drop zone's button,
   * since the Cancel button that had it is gone.
   */
  cancel(): void;
  /** Shows an error that isn't the SDK's, such as a time that doesn't read. */
  fail(error: string): void;
  /** Keeps a WAV the work made, for download, in place of the last. */
  finish(result: AudioResult): void;
  /**
   * Stops any work running, and forgets the last result and error, such as
   * when the settings change: a file made from the old settings never shows.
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
export function useAudioWork(): AudioWork {
  const [busy, setBusy] = useState<Busy>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<KeptResult>();
  const running = useRef<AbortController>(undefined);
  const chooser = useRef<HTMLButtonElement>(null);
  useEffect(() => () => running.current?.abort(), []);
  // Once stopped, the drop zone is enabled again, and takes the focus the
  // Cancel button had (WCAG 2.4.3).
  useEffect(() => {
    if (cancelled) chooser.current?.focus();
  }, [cancelled]);
  // A result's URL is freed once another replaces it, or the tool goes.
  useEffect(() => {
    if (!result) return;
    return () => URL.revokeObjectURL(result.url);
  }, [result]);

  const run: AudioWork["run"] = useCallback(async (kind, work) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setBusy(kind);
    setProgress(undefined);
    setError(undefined);
    setCancelled(false);
    setResult(undefined);
    let sdk: Sdk | undefined;
    try {
      sdk = await import("./sdk.ts");
      // Stopped, replaced or left while the SDK loaded: the work never starts.
      if (running.current !== controller || controller.signal.aborted) return undefined;
      const value = await work(sdk, controller.signal, (fraction) => {
        if (running.current === controller) setProgress(fraction);
      });
      // Work replaced or stopped while it ran gives nothing, even if it
      // finished. Work that makes something to free, such as an opened
      // recording, frees it when its signal is aborted.
      if (running.current !== controller || controller.signal.aborted) return undefined;
      return value;
    } catch (caught) {
      if (running.current !== controller || controller.signal.aborted) return undefined;
      setError(
        caught instanceof ToolError
          ? caught.message
          : sdk
            ? sdk.errorText(caught)
            : "The audio tools couldn't load. Check the connection, reload the page and try again.",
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

  const cancel = useCallback(() => {
    const controller = running.current;
    if (!controller) return;
    running.current = undefined;
    controller.abort();
    setBusy(undefined);
    setProgress(undefined);
    setCancelled(true);
  }, []);

  const fail = useCallback((message: string) => {
    setResult(undefined);
    setCancelled(false);
    setError(message);
  }, []);

  const finish = useCallback((made: AudioResult) => {
    setResult({ ...made, url: URL.createObjectURL(made.blob) });
  }, []);

  const clear = useCallback(() => {
    // Work in flight was asked for before the change, so its file would no
    // longer match what's on screen: it's stopped, and its value dropped.
    running.current?.abort();
    running.current = undefined;
    setBusy(undefined);
    setProgress(undefined);
    setResult(undefined);
    setError(undefined);
    setCancelled(false);
  }, []);

  return { busy, progress, error, cancelled, result, run, cancel, fail, finish, clear, chooser };
}

/** Text for files the drop zone turned away. */
export function rejectionText(rejections: readonly FileRejection[]): string {
  if (rejections.some(({ reason }) => reason === "count")) return "Choose one recording at a time.";
  if (rejections.some(({ reason }) => reason === "directory"))
    return "Choose audio files, not a folder.";
  return "That isn't audio this tool opens. Choose a WAV, AIFF, MP3, M4A, AAC, FLAC, Ogg, Opus or WebM file.";
}

interface AudioDropZoneProps {
  readonly work: AudioWork;
  readonly multiple?: boolean;
  readonly onFiles: (files: File[]) => void;
}

/** Where a person chooses or drops their recordings. */
export function AudioDropZone({ work, multiple = false, onFiles }: AudioDropZoneProps) {
  return (
    <FileDropZone
      accept={ACCEPTED_TYPES}
      multiple={multiple}
      disabled={work.busy !== undefined}
      buttonRef={work.chooser}
      buttonLabel={multiple ? "Choose recordings" : "Choose a recording"}
      hint={multiple ? "or drop audio files here" : "or drop an audio file here"}
      onFiles={onFiles}
      onFilesRejected={(rejections) => work.fail(rejectionText(rejections))}
    />
  );
}

/** Which formats open where: said on the page, so a missing codec is never a surprise. */
export function FormatsHint() {
  return (
    <p className="app-tool-hint">
      WAV and AIFF open in every browser. MP3, M4A, AAC, FLAC, Ogg, Opus and WebM open where this
      browser has the decoder for them, and the page says so when it doesn't.
    </p>
  );
}

/**
 * The chosen recording, once it has opened: choosing another replaces it,
 * and the one replaced, or left when the tool goes, is freed.
 */
export function useChosenRecording(
  work: AudioWork,
): [OpenedRecording | undefined, (files: File[]) => void] {
  const [recording, setRecording] = useState<OpenedRecording>();
  const latest = useRef(0);
  const { run } = work;
  useEffect(() => {
    if (!recording) return;
    return () => recording.close();
  }, [recording]);
  useEffect(
    () => () => {
      // A recording still opening when the tool goes is freed as it arrives.
      latest.current += 1;
    },
    [],
  );
  const choose = useCallback(
    (files: File[]) => {
      const [file] = files;
      if (!file) return;
      const ticket = ++latest.current;
      setRecording(undefined);
      void run("reading", async (sdk, signal, onProgress) => {
        const opened = await sdk.openRecording(file, onProgress, signal);
        // Stopped as it finished: `run` drops it, so it's freed here.
        if (signal.aborted) {
          opened.close();
          return undefined;
        }
        return opened;
      }).then((opened) => {
        if (!opened) return;
        // One chosen since, or the tool gone, replaces it: free it.
        if (ticket !== latest.current) return opened.close();
        setRecording(opened);
      });
    },
    [run],
  );
  return [recording, choose];
}

/** The chosen file's name, shown only as text, its length and format, and anything the SDK warns of. */
export function ChosenRecording({ recording }: { readonly recording: OpenedRecording }) {
  return (
    <>
      <p className="app-file">
        <span className="app-file-name">{recording.file.name}</span>{" "}
        <span className="app-file-details">
          {formatTime(recording.frames / recording.sampleRate)}, {CODEC_NAMES[recording.codec]},{" "}
          {channelsText(recording.channels)}, {recording.sampleRate.toLocaleString("en")} Hz
        </span>
      </p>
      {recording.warnings.map((warning) => (
        <p key={warning} className="app-tool-hint">
          {warning}
        </p>
      ))}
    </>
  );
}

interface SampleFormatControlProps {
  readonly value: AudioSampleFormat;
  readonly onValueChange: (value: AudioSampleFormat) => void;
  /** While work runs: the file being made keeps the format it started with. */
  readonly disabled: boolean;
}

/** How the new WAV holds its samples. */
export function SampleFormatControl({ value, onValueChange, disabled }: SampleFormatControlProps) {
  return (
    <SegmentedControl
      label="WAV samples"
      value={value}
      onValueChange={onValueChange}
      options={SAMPLE_FORMATS.map((option) => ({ ...option, disabled }))}
    />
  );
}

/**
 * The work's progress, with a way to stop it, its error, and the download
 * once it's done. The status line is always in the page, so screen readers
 * announce what changes in it.
 */
export function WorkStatus({ work }: { readonly work: AudioWork }) {
  const { result } = work;
  const label = work.busy === "reading" ? "Reading the audio" : "Making the new file";
  return (
    <>
      <div role="status" className="app-tool-status">
        {work.busy && `${label}…`}
        {work.cancelled && "Stopped."}
        {result &&
          `Done: ${durationText(result.seconds)} of ${wavText(result.sampleFormat)}. The new file is ready to download.`}
      </div>
      {work.busy && (
        <div className="app-tool-progress">
          <ProgressBar
            label={label}
            {...(work.progress === undefined ? {} : { value: work.progress, max: 1 })}
          />
          <Button onClick={work.cancel}>Cancel</Button>
        </div>
      )}
      {work.error && (
        <p className="app-tool-error" role="alert">
          {work.error}
        </p>
      )}
      {result && (
        <p className="app-tool-download">
          <ButtonLink href={result.url} download={result.name} variant="primary">
            Download {result.name}
          </ButtonLink>
        </p>
      )}
    </>
  );
}

const audioEditor = appConfig.editors.find(({ name }) => name === "Audio Editor");

/** The way to the full audio editor, for anything more. */
export function EditorLink() {
  if (!audioEditor) return null;
  return (
    <p className="app-tool-editor-link">
      Need more? The <a href={audioEditor.url}>{audioEditor.name}</a> also splits, moves and mixes
      clips on tracks, sets their volume, and plays every edit as you make it.
    </p>
  );
}
