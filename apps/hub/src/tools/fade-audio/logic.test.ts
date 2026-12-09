import { describe, expect, it } from "vitest";
import { fadeCommands, fadedName, fadeLengths } from "./logic.ts";

const RATE = 1_000;
const FRAMES = 3_000;

describe("fadeLengths", () => {
  it("reads both fades as frames", () => {
    expect(fadeLengths("0.5", "1", FRAMES, RATE)).toEqual({
      ok: true,
      fadeIn: 500,
      fadeOut: 1_000,
    });
    expect(fadeLengths("0:01.5", "0", FRAMES, RATE)).toEqual({
      ok: true,
      fadeIn: 1_500,
      fadeOut: 0,
    });
  });

  it("lets the fades fill the recording, and no more", () => {
    expect(fadeLengths("1.5", "1.5", FRAMES, RATE)).toEqual({
      ok: true,
      fadeIn: 1_500,
      fadeOut: 1_500,
    });
    expect(fadeLengths("2", "1.5", FRAMES, RATE)).toEqual({
      ok: false,
      error: "The fades together are longer than the recording, which is 0:03.00.",
    });
  });

  it("needs one fade at least", () => {
    expect(fadeLengths("0", "0:00", FRAMES, RATE)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^Both fades are 0/),
    });
  });

  it("says which length doesn't read", () => {
    expect(fadeLengths("-1", "1", FRAMES, RATE)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^The fade in doesn't read/),
    });
    expect(fadeLengths("1", "x", FRAMES, RATE)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^The fade out doesn't read/),
    });
  });
});

describe("fadeCommands", () => {
  it("sets a linear fade at each end of the clip", () => {
    expect(fadeCommands("c1", { fadeIn: 5, fadeOut: 7 })).toEqual([
      { type: "audio.setFade", key: "c1", edge: "in", frames: 5, curve: "linear" },
      { type: "audio.setFade", key: "c1", edge: "out", frames: 7, curve: "linear" },
    ]);
  });
});

describe("fadedName", () => {
  it("names the new WAV after the recording", () => {
    expect(fadedName("song.mp3")).toBe("song-faded.wav");
  });
});
