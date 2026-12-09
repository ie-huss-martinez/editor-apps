import {
  type AudioCodec,
  type AudioEngine,
  type AudioProcessor,
  type AudioSampleFormat,
  type AudioSession,
  type AudioUserCommand,
  audioLimits,
  audioMessages,
  createAudioEngine,
  createAudioProcessor,
  createAudioSession,
  isAudioError,
  mixLength,
  planLength,
} from "@hussmartinez/audio-sdk";
import { createMessages, withProcessingTime } from "@hussmartinez/sdk-core";
import { CODEC_NAMES } from "./files.ts";

/**
 * The audio tools' use of audio-sdk's headless core, without its editor: a
 * session opens a recording through the engine, which reads and decodes it,
 * takes the edits as commands, and exports it through the processor, which
 * mixes and encodes a WAV in its worker. The worker loads from the site's
 * own origin (`sdk-assets.ts`), and only when a file is first chosen: the
 * tools import this module when they need it, never at render.
 *
 * The session applies the SDK's limits to every file before it's read and
 * before it's decoded, and its time limit to every step. An export carries
 * no metadata from the file: the session starts every recording with none.
 */

const policy = audioLimits.resolve();
const messages = createMessages(audioMessages, { locale: "en" });

let engine: AudioEngine | undefined;
let processor: AudioProcessor | undefined;

/**
 * A new session on the tools' one engine and processor. A worker that
 * crashes starts again on the next call, so they're kept for the page's
 * life.
 */
function newSession(): AudioSession {
  engine ??= createAudioEngine({ assetsUrl: __AUDIO_SDK_ASSETS_URL__ });
  processor ??= createAudioProcessor({ assetsUrl: __AUDIO_SDK_ASSETS_URL__ });
  return createAudioSession({ engine, processor });
}

/** What a WAV the tools write holds: audio-sdk writes no other container. */
function wav(sampleFormat: AudioSampleFormat) {
  return { container: "wav", sampleFormat } as const;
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

/** A recording a person chose, decoded in a session of its own, ready to edit and export. */
export interface OpenedRecording {
  readonly file: File;
  readonly sampleRate: number;
  readonly channels: number;
  /** Its length, in frames at `sampleRate`: every position the SDK takes is in frames. */
  readonly frames: number;
  readonly codec: AudioCodec;
  /** The key of its one clip, which edits name. */
  readonly clipKey: string;
  /** What the person should know though it opened, such as that it looks cut short, as text. */
  readonly warnings: readonly string[];
  /** Releases its decoded audio. */
  close(): void;
  /** @internal The session that holds it. */
  readonly session: AudioSession;
}

/**
 * Opens a file in a session of its own: checks it against the SDK's
 * limits, probes it, and decodes it.
 *
 * @param onProgress - The decoding's fraction done, from 0 to 1.
 */
export async function openRecording(
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<OpenedRecording> {
  const session = newSession();
  try {
    await session.open(file, { onProgress, ...(signal ? { signal } : {}) });
    const { plan, sources, warnings } = session.getSnapshot();
    const clip = plan?.tracks[0]?.clips[0];
    const source = sources[0];
    if (!plan || !clip || !source) throw new Error("The session opened no recording.");
    return {
      file,
      sampleRate: plan.sampleRate,
      channels: plan.channels,
      frames: source.frames,
      codec: source.codec,
      clipKey: clip.key,
      warnings: warnings.map((warning) => messages.warning(warning)),
      close: () => void session.close(),
      session,
    };
  } catch (error) {
    void session.close();
    throw error;
  }
}

/**
 * Exports a recording with the edits given, such as a range to keep or
 * fades, as a WAV. The edits apply to this export only: the recording is
 * left as it opened, so the next export starts from it again. The SDK's
 * reducer checks each edit, so one that doesn't fit the recording fails
 * with its error, never silently corrected.
 *
 * @param onProgress - The fraction done, from 0 to 1.
 */
export async function exportRecording(
  recording: OpenedRecording,
  commands: readonly AudioUserCommand[],
  sampleFormat: AudioSampleFormat,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const { session } = recording;
  session.execute(commands);
  // The export takes the plan as it is when it starts, so the edits are
  // undone at once, whatever happens to the export.
  let exporting: Promise<{ readonly blob: Blob }>;
  try {
    exporting = session.export({
      format: wav(sampleFormat),
      onProgress,
      ...(signal ? { signal } : {}),
    });
  } finally {
    session.undo();
  }
  return (await exporting).blob;
}

/** What the probe learned about a file to join, before anything decodes it. */
export interface ProbedRecording {
  readonly file: File;
  /** Its expected length, in seconds. */
  readonly seconds: number;
  readonly codec: AudioCodec;
}

/**
 * Reads a file's headers, to check it's audio the SDK reads, within its
 * limits, and how long it is, without decoding it.
 */
export async function probeRecording(file: File, signal?: AbortSignal): Promise<ProbedRecording> {
  try {
    policy.check("maxFileSize", file.size);
    engine ??= createAudioEngine({ assetsUrl: __AUDIO_SDK_ASSETS_URL__ });
    const probing = engine;
    // Under the SDK's time limit, as the session probes: a crafted file
    // can't keep the worker busy for ever.
    const probe = await withProcessingTime(
      policy,
      (limited) => probing.probe(file, { signal: limited }),
      signal ? { signal } : {},
    );
    policy.check("maxChannels", probe.channels);
    policy.check("maxSampleRate", probe.sampleRate);
    policy.check("maxDuration", Math.ceil((probe.frameBound * 1000) / probe.sampleRate));
    policy.check("maxDecodedSize", probe.frameBound * probe.channels * 4);
    return { file, seconds: probe.expectedFrames / probe.sampleRate, codec: probe.codec };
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
export interface JoinedRecording {
  readonly blob: Blob;
  /** Its length, in seconds. */
  readonly seconds: number;
}

/**
 * Joins files end to end, in the order given, into one WAV: the first
 * opens a session, at its sample rate, and each of the others goes on the
 * same track where the last ends, converted to that rate, widening the
 * channels if it has more. Nothing overlaps, so nothing is mixed.
 *
 * @param onProgress - The fraction done, from 0 to 1, over decoding every
 *   file and the export.
 */
export async function joinRecordings(
  files: readonly File[],
  sampleFormat: AudioSampleFormat,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<JoinedRecording> {
  checkFileCount(files.length);
  const steps = files.length + 1;
  const session = newSession();
  try {
    for (const [index, file] of files.entries()) {
      const options = {
        onProgress: (fraction: number) => onProgress((index + fraction) / steps),
        ...(signal ? { signal } : {}),
      };
      try {
        const plan = session.getSnapshot().plan;
        const track = plan?.tracks[0]?.key;
        if (!plan || track === undefined) await session.open(file, options);
        else await session.insert(file, { ...options, track, at: planLength(plan) });
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new FileFailure(file.name, error);
      }
    }
    const plan = session.getSnapshot().plan;
    const { blob } = await session.export({
      format: wav(sampleFormat),
      onProgress: (fraction) => onProgress((files.length + fraction) / steps),
      ...(signal ? { signal } : {}),
    });
    return { blob, seconds: plan ? mixLength(plan) / plan.sampleRate : 0 };
  } finally {
    void session.close();
  }
}

/**
 * What to tell a person when a recording can't be opened or made: the
 * SDK's text for its error code, never the error's own message, which may
 * hold text from the file. When the browser lacks the file's codec, it
 * says which. A file that failed among several is named, as text.
 */
export function errorText(error: unknown): string {
  if (error instanceof FileFailure) return `${error.fileName}: ${errorText(error.cause)}`;
  const text = messages.error(error);
  if (isAudioError(error, "DECODE_FAILED")) {
    const codec = error.details?.["codec"];
    const name = typeof codec === "string" ? CODEC_NAMES[codec as AudioCodec] : undefined;
    if (name) return `This file is ${name}. ${text}`;
  }
  return text;
}
