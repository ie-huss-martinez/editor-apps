import { crc32, deflateSync, inflateSync } from "node:zlib";

/**
 * Images written and read here, so the repository holds no binary fixture
 * and the tests need no image library: PNGs, written and decoded in full,
 * and the headers of the JPEG and WebP files the tools make.
 */

/** An RGBA colour, each channel 0 to 255. */
export type Rgba = readonly [r: number, g: number, b: number, a: number];

/** Pixels, row by row, four bytes each. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** The colour at a pixel. */
export function pixelAt({ width, data }: Pixels, x: number, y: number): Rgba {
  const at = (y * width + x) * 4;
  return [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0, data[at + 3] ?? 0];
}

/** Pixels painted by a function of their place. */
export function paint(
  width: number,
  height: number,
  colour: (x: number, y: number) => Rgba,
): Pixels {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(colour(x, y), (y * width + x) * 4);
  }
  return { width, height, data };
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}

/**
 * A PNG of the pixels: 8-bit RGBA, unfiltered, with any extra chunks, such
 * as metadata, before its data.
 */
export function encodePng(pixels: Pixels, extra: readonly Buffer[] = []): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(pixels.width, 0);
  header.writeUInt32BE(pixels.height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc(pixels.height * (pixels.width * 4 + 1));
  for (let y = 0; y < pixels.height; y += 1) {
    const row = pixels.data.subarray(y * pixels.width * 4, (y + 1) * pixels.width * 4);
    rows.set(row, y * (pixels.width * 4 + 1) + 1);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", header),
    ...extra,
    pngChunk("IDAT", deflateSync(rows)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A PNG `tEXt` chunk, such as a comment a file carries. */
export function pngText(keyword: string, text: string): Buffer {
  return pngChunk("tEXt", Buffer.from(`${keyword}\0${text}`, "latin1"));
}

/**
 * PNG chunks of every kind that carries metadata: text, compressed and
 * international text, a modification time, and EXIF with a camera and a
 * place.
 */
export function pngMetadata(make: string): Buffer[] {
  const time = Buffer.from([0x07, 0xea, 12, 9, 10, 30, 0]);
  return [
    pngText("Comment", "taken at home"),
    pngChunk("zTXt", Buffer.concat([Buffer.from("Author\0\0", "latin1"), deflateSync("Someone")])),
    pngChunk("iTXt", Buffer.from("Description\0\0\0en\0\0in the garden", "utf8")),
    pngChunk("tIME", time),
    pngChunk("eXIf", exifTiff(make, [51, 30, 0])),
  ];
}

/** The chunks of a PNG, by type, in order. */
export function pngChunks(bytes: Buffer): string[] {
  const types: string[] = [];
  for (let at = 8; at + 8 <= bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    types.push(bytes.toString("latin1", at + 4, at + 8));
    at += 12 + length;
  }
  return types;
}

/**
 * Decodes a PNG of 8-bit RGB or RGBA, not interlaced, as browsers write
 * them, with any of the five row filters, to RGBA pixels.
 */
export function decodePng(bytes: Buffer): Pixels {
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error("Not a PNG.");
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  for (let at = 8; at + 8 <= bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, colourType, , , interlace] = body.subarray(8, 13);
      if (depth !== 8 || interlace !== 0 || (colourType !== 2 && colourType !== 6)) {
        throw new Error(`An unexpected PNG: depth ${depth}, colour type ${colourType}.`);
      }
      channels = colourType === 6 ? 4 : 3;
    }
    if (type === "IDAT") data.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const rows = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? (rows[y * stride + i - channels] ?? 0) : 0;
      const up = y > 0 ? (rows[(y - 1) * stride + i] ?? 0) : 0;
      const corner = y > 0 && i >= channels ? (rows[(y - 1) * stride + i - channels] ?? 0) : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      }
      rows[y * stride + i] = ((line[i] ?? 0) + predicted) & 0xff;
    }
  }
  if (channels === 4) return { width, height, data: rows };
  const rgba = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p += 1) {
    rgba.set(rows.subarray(p * 3, p * 3 + 3), p * 4);
    rgba[p * 4 + 3] = 255;
  }
  return { width, height, data: rgba };
}

/**
 * A JPEG's segments, by marker, up to the start of its image data: such as
 * `0xffe0` for JFIF and `0xffe1` for EXIF.
 */
export function jpegMarkers(bytes: Buffer): number[] {
  const markers: number[] = [];
  for (let at = 2; at + 4 <= bytes.length; ) {
    const marker = bytes.readUInt16BE(at);
    markers.push(marker);
    if (marker === 0xffda) break;
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return markers;
}

/**
 * EXIF, as TIFF data: the camera's maker, and where the photo was taken, as
 * GPS tags.
 */
export function exifTiff(make: string, latitude: readonly [number, number, number]): Buffer {
  const makeBytes = Buffer.from(`${make}\0`, "latin1");
  // TIFF header, IFD0 (2 entries), the maker, the GPS IFD (2 entries), its latitude.
  const ifd0 = 8;
  const makeAt = ifd0 + 2 + 2 * 12 + 4;
  const gps = makeAt + makeBytes.length;
  const latitudeAt = gps + 2 + 2 * 12 + 4;
  const tiff = Buffer.alloc(latitudeAt + 24);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(ifd0, 4);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    tiff.writeUInt16BE(tag, at);
    tiff.writeUInt16BE(type, at + 2);
    tiff.writeUInt32BE(count, at + 4);
    tiff.writeUInt32BE(value, at + 8);
  };
  tiff.writeUInt16BE(2, ifd0);
  entry(ifd0 + 2, 0x010f, 2, makeBytes.length, makeAt); // Make, ASCII
  entry(ifd0 + 14, 0x8825, 4, 1, gps); // GPSInfo, LONG
  makeBytes.copy(tiff, makeAt);
  tiff.writeUInt16BE(2, gps);
  entry(gps + 2, 0x0001, 2, 2, 0); // GPSLatitudeRef, ASCII, inline
  tiff.write("N", gps + 10, "latin1");
  entry(gps + 14, 0x0002, 5, 3, latitudeAt); // GPSLatitude, RATIONAL × 3
  latitude.forEach((value, index) => {
    tiff.writeUInt32BE(value, latitudeAt + index * 8);
    tiff.writeUInt32BE(1, latitudeAt + index * 8 + 4);
  });
  return tiff;
}

/** A JPEG with an EXIF segment added after its start, as {@link exifTiff} writes it. */
export function withExif(
  jpeg: Buffer,
  make: string,
  latitude: readonly [number, number, number],
): Buffer {
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), exifTiff(make, latitude)]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, payload, jpeg.subarray(2)]);
}

/** What an image file is, read from its headers: its format and its size. */
export interface ImageInfo {
  readonly format: "png" | "jpeg" | "webp" | "unknown";
  readonly width: number;
  readonly height: number;
}

/** Reads a PNG's, JPEG's or WebP's format and size from its headers. */
export function imageInfo(bytes: Buffer): ImageInfo {
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { format: "png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 9 <= bytes.length; ) {
      const marker = bytes.readUInt16BE(at);
      // A start of frame: baseline, extended or progressive.
      if (marker >= 0xffc0 && marker <= 0xffc2) {
        return {
          format: "jpeg",
          height: bytes.readUInt16BE(at + 5),
          width: bytes.readUInt16BE(at + 7),
        };
      }
      at += 2 + bytes.readUInt16BE(at + 2);
    }
  }
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") {
    const chunk = bytes.toString("latin1", 12, 16);
    if (chunk === "VP8X") {
      return {
        format: "webp",
        width: bytes.readUIntLE(24, 3) + 1,
        height: bytes.readUIntLE(27, 3) + 1,
      };
    }
    if (chunk === "VP8L") {
      const bits = bytes.readUInt32LE(21);
      return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8 ") {
      return {
        format: "webp",
        width: bytes.readUInt16LE(26) & 0x3fff,
        height: bytes.readUInt16LE(28) & 0x3fff,
      };
    }
  }
  return { format: "unknown", width: 0, height: 0 };
}

/** The chunks of a WebP file, by type, in order. */
export function webpChunks(bytes: Buffer): string[] {
  const types: string[] = [];
  for (let at = 12; at + 8 <= bytes.length; ) {
    const length = bytes.readUInt32LE(at + 4);
    types.push(bytes.toString("latin1", at, at + 4));
    at += 8 + length + (length % 2);
  }
  return types;
}
