import { describe, expect, it } from "vitest";
import { BASE_NAME_MAX_BYTES } from "../names.ts";
import { ACCEPTED_TYPES, audioOutputName, channelsText, wavText } from "./files.ts";

describe("audioOutputName", () => {
  it("swaps the extension for the suffix and .wav", () => {
    expect(audioOutputName("interview.mp3", "trimmed")).toBe("interview-trimmed.wav");
    expect(audioOutputName("take 2.final.flac", "faded")).toBe("take 2.final-faded.wav");
    expect(audioOutputName("noextension", "trimmed")).toBe("noextension-trimmed.wav");
  });

  it("cleans the name with the other tools' rule, and falls back when nothing's left", () => {
    expect(audioOutputName("a/b\u202Ec:d.wav", "trimmed")).toBe("a b c d-trimmed.wav");
    expect(audioOutputName("...wav", "faded")).toBe("audio-faded.wav");
    expect(audioOutputName(".mp3", "faded")).toBe("audio-faded.wav");
  });

  it("takes at most the other tools' 100 bytes of the person's name", () => {
    const name = audioOutputName(`${"é".repeat(200)}.wav`, "trimmed");
    const base = name.slice(0, -"-trimmed.wav".length);
    expect(new TextEncoder().encode(base).length).toBeLessThanOrEqual(BASE_NAME_MAX_BYTES);
    expect(base).toBe("é".repeat(BASE_NAME_MAX_BYTES / 2));
  });
});

describe("the formats", () => {
  it("accept the containers audio-sdk reads, by type and by extension", () => {
    const accepted = ACCEPTED_TYPES.split(",");
    for (const extension of [".wav", ".aiff", ".flac", ".mp3", ".m4a", ".ogg", ".opus", ".webm"]) {
      expect(accepted).toContain(extension);
    }
    expect(accepted).toContain("audio/mpeg");
  });

  it("read as people say them", () => {
    expect(wavText("pcm16")).toBe("16-bit WAV");
    expect(wavText("float32")).toBe("32-bit float WAV");
    expect(channelsText(1)).toBe("mono");
    expect(channelsText(2)).toBe("stereo");
    expect(channelsText(6)).toBe("6 channels");
  });
});
