import { videoLimitDefinitions } from "@hussmartinez/video-sdk";
import { describe, expect, it } from "vitest";
import { BASE_NAME_MAX_BYTES } from "../names.ts";
import {
  ACCEPTED_TYPES,
  codecName,
  containerText,
  exportContainer,
  fileSizeText,
  frameRateText,
  LIMITS,
  MIN_DURATION,
  sizeText,
  tooShort,
  videoOutputName,
} from "./files.ts";

describe("videoOutputName", () => {
  it("swaps the extension for the suffix and the container written", () => {
    expect(videoOutputName("holiday.mov", "trimmed", "mp4")).toBe("holiday-trimmed.mp4");
    expect(videoOutputName("take 2.final.mkv", "rotated", "webm")).toBe(
      "take 2.final-rotated.webm",
    );
    expect(videoOutputName("noextension", "muted", "mp4")).toBe("noextension-muted.mp4");
  });

  it("cleans the name with the other tools' rule, and falls back when nothing's left", () => {
    expect(videoOutputName("a/b\u202Ec:d.mp4", "trimmed", "mp4")).toBe("a b c d-trimmed.mp4");
    expect(videoOutputName("...mp4", "muted", "webm")).toBe("video-muted.webm");
    expect(videoOutputName(".webm", "muted", "mp4")).toBe("video-muted.mp4");
  });

  it("takes at most the other tools' 100 bytes of the person's name", () => {
    const name = videoOutputName(`${"é".repeat(200)}.mp4`, "trimmed", "mp4");
    const base = name.slice(0, -"-trimmed.mp4".length);
    expect(new TextEncoder().encode(base).length).toBeLessThanOrEqual(BASE_NAME_MAX_BYTES);
    expect(base).toBe("é".repeat(BASE_NAME_MAX_BYTES / 2));
  });
});

describe("what the page says", () => {
  it("accepts the containers video-sdk opens, by type and by extension", () => {
    const accepted = ACCEPTED_TYPES.split(",");
    for (const extension of [".mp4", ".mov", ".webm", ".mkv", ".dav"]) {
      expect(accepted).toContain(extension);
    }
    expect(accepted).toContain("video/quicktime");
  });

  it("says the SDK's own default limits", () => {
    expect(LIMITS.fileSize.bytes).toBe(videoLimitDefinitions.maxFileSize.default);
    expect(LIMITS.duration.milliseconds).toBe(videoLimitDefinitions.maxDuration.default);
    expect(LIMITS.framePixels.pixels).toBe(videoLimitDefinitions.maxFramePixels.default);
    expect(LIMITS.frameRate.perSecond).toBe(videoLimitDefinitions.maxFrameRate.default);
    expect(LIMITS.files.count).toBe(videoLimitDefinitions.maxFiles.default);
  });

  it("names codecs from their WebCodecs strings, and only those it knows", () => {
    expect(codecName("avc1.64001f")).toBe("H.264");
    expect(codecName("hvc1.1.6.L93.B0")).toBe("HEVC");
    expect(codecName("vp09.00.31.08")).toBe("VP9");
    expect(codecName("vp8")).toBe("VP8");
    expect(codecName("av01.0.05M.08")).toBe("AV1");
    expect(codecName("mp4a.40.2")).toBe("AAC");
    expect(codecName("opus")).toBe("Opus");
    expect(codecName("<b>x</b>")).toBeUndefined();
  });

  it("reads sizes, rates and containers as people say them", () => {
    expect(sizeText(1920, 1080)).toBe("1,920 × 1,080");
    expect(frameRateText(30)).toBe("30");
    expect(frameRateText(30_000 / 1_001)).toBe("29.97");
    expect(fileSizeText(512)).toBe("512 bytes");
    expect(fileSizeText(28_040)).toBe("28 KB");
    expect(fileSizeText(12_400_000)).toBe("12.4 MB");
    expect(fileSizeText(4_000_000_000)).toBe("4 GB");
    expect(containerText("mp4")).toBe("MP4");
    expect(containerText("webm")).toBe("WebM");
  });
});

describe("the SDK's gaps, worked around", () => {
  it("refuses a video shorter than one second, whose frame rate the SDK misreads", () => {
    expect(MIN_DURATION).toBe(1_000_000);
    expect(tooShort(999_999)).toBe(true);
    expect(tooShort(500_000)).toBe(true);
    expect(tooShort(33_333)).toBe(true);
    expect(tooShort(1_000_000)).toBe(false);
    expect(tooShort(3_000_000)).toBe(false);
  });

  it("asks for MP4 as nothing, so the SDK falls back to WebM, and WebM by name", () => {
    expect(exportContainer("mp4")).toBeUndefined();
    expect(exportContainer("webm")).toBe("webm");
  });
});
