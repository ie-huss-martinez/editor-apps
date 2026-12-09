import { chromium } from "@playwright/test";

/**
 * Reads the videos the tools make, so the tests need no video library: the
 * tracks an MP4 or WebM file declares, its picture's size and how many
 * frames its video track holds, read from the container's own structure;
 * and, decoded in Chromium, the colour of a point at a time, so a test can
 * tell which part of a video was kept, in what order and which way up.
 */

export interface Track {
  readonly kind: "video" | "audio" | "other";
  /** The codec as the container names it, such as `avc1`, `Opus` or `V_VP9`. */
  readonly codec: string;
  /** For a video track: its picture's size, and how many frames it holds. */
  readonly width?: number;
  readonly height?: number;
  readonly frames?: number;
}

export interface VideoFileContents {
  readonly container: "mp4" | "webm";
  readonly tracks: readonly Track[];
  /** The one video track. */
  readonly video: Track & {
    readonly width: number;
    readonly height: number;
    readonly frames: number;
  };
  readonly hasAudio: boolean;
}

/** Reads what a tool made, as MP4 or WebM. */
export function inspectVideo(bytes: Buffer): VideoFileContents {
  const tracks = bytes.toString("ascii", 4, 8) === "ftyp" ? readMp4(bytes) : undefined;
  const container = tracks ? "mp4" : "webm";
  if (!tracks && bytes.readUInt32BE(0) !== 0x1a45dfa3) {
    throw new Error("Neither an MP4 nor a WebM file.");
  }
  const all = tracks ?? readWebm(bytes);
  const videos = all.filter((track) => track.kind === "video");
  const [video] = videos;
  if (videos.length !== 1 || !video?.width || !video.height || video.frames === undefined) {
    throw new Error(`Expected one video track, found ${videos.length}.`);
  }
  return {
    container,
    tracks: all,
    video: { ...video, width: video.width, height: video.height, frames: video.frames },
    hasAudio: all.some((track) => track.kind === "audio"),
  };
}

// MP4: boxes, each a 32-bit size and a four-letter type.

interface Box {
  readonly type: string;
  readonly start: number;
  readonly end: number;
}

function boxes(bytes: Buffer, start: number, end: number): Box[] {
  const found: Box[] = [];
  for (let at = start; at + 8 <= end; ) {
    let size = bytes.readUInt32BE(at);
    let header = 8;
    if (size === 1) {
      size = Number(bytes.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) throw new Error("A box runs past its parent.");
    found.push({
      type: bytes.toString("latin1", at + 4, at + 8),
      start: at + header,
      end: at + size,
    });
    at += size;
  }
  return found;
}

function child(bytes: Buffer, parent: Box, type: string): Box | undefined {
  return boxes(bytes, parent.start, parent.end).find((box) => box.type === type);
}

function path(bytes: Buffer, parent: Box, types: readonly string[]): Box | undefined {
  let box: Box | undefined = parent;
  for (const type of types) box = box && child(bytes, box, type);
  return box;
}

function readMp4(bytes: Buffer): Track[] {
  const moov = boxes(bytes, 0, bytes.length).find((box) => box.type === "moov");
  if (!moov) throw new Error("The MP4 has no movie box; a fragmented one isn't read here.");
  return boxes(bytes, moov.start, moov.end)
    .filter((box) => box.type === "trak")
    .map((trak) => {
      const hdlr = path(bytes, trak, ["mdia", "hdlr"]);
      const stbl = path(bytes, trak, ["mdia", "minf", "stbl"]);
      const stsd = stbl && child(bytes, stbl, "stsd");
      const stsz = stbl && child(bytes, stbl, "stsz");
      const handler = hdlr ? bytes.toString("latin1", hdlr.start + 8, hdlr.start + 12) : "";
      // The first sample entry: its size, then its type, the codec.
      const entry = stsd ? stsd.start + 8 : 0;
      const codec = stsd ? bytes.toString("latin1", entry + 4, entry + 8) : "";
      if (handler !== "vide") {
        return { kind: handler === "soun" ? "audio" : "other", codec } as const;
      }
      return {
        kind: "video",
        codec,
        // A visual sample entry's width and height, after 24 bytes of its own fields.
        width: bytes.readUInt16BE(entry + 32),
        height: bytes.readUInt16BE(entry + 34),
        frames: stsz ? bytes.readUInt32BE(stsz.start + 8) : 0,
      } as const;
    });
}

// WebM: EBML elements, each a variable-length ID and size.

const SEGMENT = 0x18538067;
const TRACKS = 0x1654ae6b;
const TRACK_ENTRY = 0xae;
const TRACK_NUMBER = 0xd7;
const TRACK_TYPE = 0x83;
const CODEC_ID = 0x86;
const VIDEO = 0xe0;
const PIXEL_WIDTH = 0xb0;
const PIXEL_HEIGHT = 0xba;
const CLUSTER = 0x1f43b675;
const SIMPLE_BLOCK = 0xa3;
const BLOCK_GROUP = 0xa0;
const BLOCK = 0xa1;

interface Element {
  readonly id: number;
  readonly start: number;
  readonly end: number;
}

/** A variable-length integer: its value, with or without its length marker, and its length. */
function vint(bytes: Buffer, at: number, keepMarker: boolean): { value: number; length: number } {
  const first = bytes[at] ?? 0;
  let length = 1;
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length += 1;
  if (length > 8) throw new Error("A malformed EBML number.");
  let value = keepMarker ? first : first & (0xff >> length);
  for (let index = 1; index < length; index += 1) value = value * 256 + (bytes[at + index] ?? 0);
  return { value, length };
}

/** The elements from `start` to `end`. An element of unknown size runs to `end`. */
function elements(bytes: Buffer, start: number, end: number): Element[] {
  const found: Element[] = [];
  for (let at = start; at < end; ) {
    const id = vint(bytes, at, true);
    const size = vint(bytes, at + id.length, false);
    const body = at + id.length + size.length;
    const unknown = size.value === 2 ** (7 * size.length) - 1;
    const close = unknown ? end : body + size.value;
    found.push({ id: id.value, start: body, end: close });
    at = close;
  }
  return found;
}

function unsigned(bytes: Buffer, element: Element): number {
  let value = 0;
  for (let at = element.start; at < element.end; at += 1) value = value * 256 + (bytes[at] ?? 0);
  return value;
}

function readWebm(bytes: Buffer): Track[] {
  const [, segment] = elements(bytes, 0, bytes.length);
  if (segment?.id !== SEGMENT) throw new Error("The WebM has no segment.");
  const top = elements(bytes, segment.start, segment.end);
  const entries = top
    .filter(({ id }) => id === TRACKS)
    .flatMap((tracks) => elements(bytes, tracks.start, tracks.end))
    .filter(({ id }) => id === TRACK_ENTRY);
  // How many blocks each track has: a block's first number is its track.
  const blocks = new Map<number, number>();
  const count = (block: Element) => {
    const track = vint(bytes, block.start, false).value;
    blocks.set(track, (blocks.get(track) ?? 0) + 1);
  };
  for (const cluster of top.filter(({ id }) => id === CLUSTER)) {
    for (const element of elements(bytes, cluster.start, cluster.end)) {
      if (element.id === SIMPLE_BLOCK) count(element);
      if (element.id === BLOCK_GROUP) {
        for (const block of elements(bytes, element.start, element.end)) {
          if (block.id === BLOCK) count(block);
        }
      }
    }
  }
  return entries.map((entry) => {
    const fields = elements(bytes, entry.start, entry.end);
    const field = (id: number) => fields.find((element) => element.id === id);
    const numberField = field(TRACK_NUMBER);
    const typeField = field(TRACK_TYPE);
    const codecField = field(CODEC_ID);
    const type = typeField ? unsigned(bytes, typeField) : 0;
    const codec = codecField ? bytes.toString("latin1", codecField.start, codecField.end) : "";
    if (type !== 1) return { kind: type === 2 ? "audio" : "other", codec } as const;
    const video = field(VIDEO);
    const picture = video ? elements(bytes, video.start, video.end) : [];
    const size = (id: number) => {
      const element = picture.find((candidate) => candidate.id === id);
      return element ? unsigned(bytes, element) : 0;
    };
    return {
      kind: "video",
      codec,
      width: size(PIXEL_WIDTH),
      height: size(PIXEL_HEIGHT),
      frames: blocks.get(numberField ? unsigned(bytes, numberField) : 0) ?? 0,
    } as const;
  });
}

// Colours, decoded in Chromium.

/** A point of a picture, in its pixels, at a time, in seconds. */
export interface Sample {
  readonly seconds: number;
  readonly x: number;
  readonly y: number;
}

const NAMED = {
  red: [255, 0, 0],
  lime: [0, 255, 0],
  blue: [0, 0, 255],
  white: [255, 255, 255],
  black: [0, 0, 0],
  gray: [128, 128, 128],
} as const;

export type ColourName = keyof typeof NAMED;

/** The nearest of the fixtures' colours to an RGB value. */
export function nameColour(rgb: readonly number[]): ColourName {
  let best: ColourName = "black";
  let distance = Number.POSITIVE_INFINITY;
  for (const [name, named] of Object.entries(NAMED) as [ColourName, readonly number[]][]) {
    const d = named.reduce((sum, value, index) => sum + (value - (rgb[index] ?? 0)) ** 2, 0);
    if (d < distance) {
      best = name;
      distance = d;
    }
  }
  return best;
}

/**
 * The colour at each sample of a video, by name, decoded by Chromium's own
 * `<video>`, in a browser of its own, on a blank page with no policy. Each
 * engine's file is read the same way, so a file WebKit or Firefox made is
 * checked as another browser would play it, and Playwright's Linux WebKit,
 * whose `<video>` frames don't draw onto a canvas, needn't decode it.
 *
 * `seeked` says the frame is decoded, not that it has reached the element
 * to draw from: under load, a draw straight after it drew nothing, which
 * read as black. So the video is in the page, where Chromium presents its
 * frames, each sample waits for the frame's presentation too, the canvas
 * is cleared first, and a sample counts only once its pixel is opaque, as
 * every decoded pixel is: an empty draw leaves it transparent.
 */
export async function coloursAt(
  bytes: Buffer,
  type: "video/mp4" | "video/webm",
  samples: readonly Sample[],
): Promise<ColourName[]> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const rgb = await page.evaluate(
      async ({ base64, type, samples }) => {
        const data = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
        const video = document.createElement("video");
        video.muted = true;
        document.body.append(video);
        video.src = URL.createObjectURL(new Blob([data], { type }));
        await new Promise((loaded, failed) => {
          video.onloadeddata = loaded;
          video.onerror = () => failed(new Error(`The video didn't load: ${video.error?.message}`));
        });
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("No 2D canvas.");
        const wait = (milliseconds: number) =>
          new Promise((done) => setTimeout(done, milliseconds));
        const found: number[][] = [];
        for (const { seconds, x, y } of samples) {
          // Asked before the seek, so the seeked frame's presentation isn't missed.
          const presented = new Promise((done) => video.requestVideoFrameCallback(done));
          const seeked = new Promise((done) => {
            video.onseeked = done;
          });
          video.currentTime = seconds;
          await seeked;
          await Promise.race([presented, wait(2_000)]);
          let pixel: Uint8ClampedArray | undefined;
          for (let tries = 0; tries < 50 && !pixel; tries += 1) {
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.drawImage(video, 0, 0);
            const read = context.getImageData(x, y, 1, 1).data;
            if (read[3] === 255) pixel = read;
            else await wait(100);
          }
          if (!pixel) throw new Error(`No frame drew at ${seconds} s.`);
          found.push([...pixel.slice(0, 3)]);
        }
        return found;
      },
      { base64: bytes.toString("base64"), type, samples },
    );
    return rgb.map(nameColour);
  } finally {
    await browser.close();
  }
}
