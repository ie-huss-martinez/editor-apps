/**
 * Audio written and read here, so the repository holds no binary fixture
 * and the tests need no audio library: WAV files of tones of known
 * frequency and length, a FLAC file of one, which some engines can't
 * decode, and a reader for the WAV files the tools make, down to their
 * samples.
 */

/** A stretch of a tone: its frequency in hertz, and how long it lasts. */
export interface Tone {
  readonly hertz: number;
  readonly seconds: number;
}

/** The samples of tones played one after another, from -1 to 1, at `amplitude`. */
export function toneSamples(rate: number, tones: readonly Tone[], amplitude = 0.5): Float32Array {
  const frames = tones.reduce((total, { seconds }) => total + Math.round(seconds * rate), 0);
  const samples = new Float32Array(frames);
  let at = 0;
  for (const { hertz, seconds } of tones) {
    const length = Math.round(seconds * rate);
    for (let frame = 0; frame < length; frame += 1) {
      samples[at + frame] = Math.sin((2 * Math.PI * hertz * frame) / rate) * amplitude;
    }
    at += length;
  }
  return samples;
}

/** A 16-bit PCM WAV of the samples, the same on every channel. */
export function wavFile(samples: Float32Array, rate: number, channels = 1): Buffer {
  const dataBytes = samples.length * channels * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write("RIFF", 0, "ascii");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8, "ascii");
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * channels * 2, 28);
  wav.writeUInt16LE(channels * 2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36, "ascii");
  wav.writeUInt32LE(dataBytes, 40);
  let offset = 44;
  for (const sample of samples) {
    const value = Math.max(-32_768, Math.min(32_767, Math.round(sample * 32_767)));
    for (let channel = 0; channel < channels; channel += 1) {
      wav.writeInt16LE(value, offset);
      offset += 2;
    }
  }
  return wav;
}

/** A WAV of tones played one after another, mono unless asked. */
export function toneWav(rate: number, tones: readonly Tone[], channels = 1): Buffer {
  return wavFile(toneSamples(rate, tones), rate, channels);
}

/** CRC-8 of FLAC's frame headers: polynomial 0x07. */
function crc8(bytes: readonly number[]): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : crc << 1;
  }
  return crc & 0xff;
}

/** CRC-16 of FLAC's frames: polynomial 0x8005. */
function crc16(bytes: readonly number[]): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

/** FLAC's UTF-8-like coding of a frame's number. */
function frameNumber(value: number): number[] {
  if (value < 0x80) return [value];
  if (value < 0x800) return [0xc0 | (value >> 6), 0x80 | (value & 0x3f)];
  return [0xe0 | (value >> 12), 0x80 | ((value >> 6) & 0x3f), 0x80 | (value & 0x3f)];
}

/**
 * A mono 16-bit FLAC file of the samples, with verbatim subframes, the
 * simplest valid coding, and correct checksums, so browsers that have the
 * codec decode it. The sample rate is read from STREAMINFO.
 */
export function flacFile(samples: Float32Array, rate: number): Buffer {
  const blockSize = 4_096;
  const streamInfo = Buffer.alloc(34);
  streamInfo.writeUInt16BE(blockSize, 0);
  streamInfo.writeUInt16BE(blockSize, 2);
  // Sample rate (20 bits), channels − 1 (3), bits − 1 (5), total frames (36).
  streamInfo.writeUInt32BE(((rate << 12) | (0 << 9) | (15 << 4)) >>> 0, 10);
  streamInfo.writeUInt32BE(samples.length, 14);
  const bytes: number[] = [
    ...Buffer.from("fLaC", "ascii"),
    0x80, // STREAMINFO, the last metadata block
    0,
    0,
    34,
    ...streamInfo,
  ];
  for (let start = 0, index = 0; start < samples.length; start += blockSize, index += 1) {
    const length = Math.min(blockSize, samples.length - start);
    const header = [
      0xff,
      0xf8,
      // A block size of 16 bits after the header; the rate as in STREAMINFO.
      0x70,
      // Mono; 16-bit samples.
      0x08,
      ...frameNumber(index),
      ((length - 1) >> 8) & 0xff,
      (length - 1) & 0xff,
    ];
    const frame = [...header, crc8(header), 0x02];
    for (let i = start; i < start + length; i += 1) {
      const value = Math.max(-32_768, Math.min(32_767, Math.round((samples[i] ?? 0) * 32_767)));
      const unsigned = value < 0 ? value + 65_536 : value;
      frame.push(unsigned >> 8, unsigned & 0xff);
    }
    const crc = crc16(frame);
    bytes.push(...frame, crc >> 8, crc & 0xff);
  }
  return Buffer.from(bytes);
}

/** What a WAV a tool made holds. */
export interface Wav {
  readonly rate: number;
  readonly channels: number;
  readonly bits: number;
  /** 1 for integer PCM, 3 for floating point. */
  readonly format: number;
  readonly frames: number;
  /** Each channel's samples, from -1 to 1. */
  readonly channelData: readonly Float32Array[];
  /** The first channel's samples. */
  readonly samples: Float32Array;
}

/** Reads a WAV, of 16- or 24-bit PCM or 32-bit floats, chunk by chunk, every channel. */
export function readWav(bytes: Buffer): Wav {
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Not a RIFF WAVE file.");
  }
  let fmt: { format: number; channels: number; rate: number; bits: number } | undefined;
  for (let offset = 12; offset + 8 <= bytes.length; ) {
    const id = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      let format = bytes.readUInt16LE(body);
      // WAVE_FORMAT_EXTENSIBLE: the format is the sub-format's first two bytes.
      if (format === 0xfffe) format = bytes.readUInt16LE(body + 24);
      fmt = {
        format,
        channels: bytes.readUInt16LE(body + 2),
        rate: bytes.readUInt32LE(body + 4),
        bits: bytes.readUInt16LE(body + 14),
      };
    } else if (id === "data") {
      if (!fmt) throw new Error("The data chunk comes before the format.");
      const width = fmt.bits / 8;
      const frames = Math.floor(size / (width * fmt.channels));
      const channelData = Array.from({ length: fmt.channels }, () => new Float32Array(frames));
      for (let frame = 0; frame < frames; frame += 1) {
        for (const [channel, samples] of channelData.entries()) {
          const at = body + (frame * fmt.channels + channel) * width;
          samples[frame] =
            fmt.format === 3
              ? bytes.readFloatLE(at)
              : fmt.bits === 24
                ? bytes.readIntLE(at, 3) / 8_388_608
                : bytes.readInt16LE(at) / 32_768;
        }
      }
      return { ...fmt, frames, channelData, samples: channelData[0] ?? new Float32Array() };
    }
    offset = body + size + (size % 2);
  }
  throw new Error("The WAV has no data chunk.");
}

/** The root mean square of one channel's samples from one time to another, in seconds. */
export function rms(wav: Wav, from: number, to: number, channel = 0): number {
  const samples = wav.channelData[channel] ?? new Float32Array();
  const start = Math.round(from * wav.rate);
  const end = Math.round(to * wav.rate);
  let sum = 0;
  for (let frame = start; frame < end; frame += 1) sum += (samples[frame] ?? 0) ** 2;
  return Math.sqrt(sum / Math.max(1, end - start));
}

/**
 * A tone's frequency on one channel from one time to another, in hertz,
 * from how often it crosses zero upwards.
 */
export function frequency(wav: Wav, from: number, to: number, channel = 0): number {
  const samples = wav.channelData[channel] ?? new Float32Array();
  const start = Math.round(from * wav.rate);
  const end = Math.round(to * wav.rate);
  let crossings = 0;
  for (let frame = start + 1; frame < end; frame += 1) {
    if ((samples[frame - 1] ?? 0) < 0 && (samples[frame] ?? 0) >= 0) crossings += 1;
  }
  return crossings / (to - from);
}
