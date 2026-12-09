import { describe, expect, it } from "vitest";
import { BASE_NAME_MAX_BYTES, baseName } from "./names.ts";

const PNG = /\.png$/i;

describe("baseName", () => {
  it("takes the extension off", () => {
    expect(baseName("Photo.PNG", PNG, "image")).toBe("Photo");
  });

  it("drops paths, reserved, control and bidirectional characters, and leading dots", () => {
    const rtlOverride = String.fromCharCode(0x202e);
    expect(baseName(`../a/b\\c${rtlOverride}gnp.exe.png`, PNG, "image")).toBe("a b c gnp.exe");
    expect(baseName(`a${String.fromCharCode(0)}b.png`, PNG, "image")).toBe("a b");
    expect(baseName("...hidden.png", PNG, "image")).toBe("hidden");
    // A dot left after a separator is replaced, too.
    expect(baseName("/../.hidden.png", PNG, "image")).toBe("hidden");
    expect(baseName(". .hidden.png", PNG, "image")).toBe("hidden");
    expect(baseName("..\\ ..\\.x.png", PNG, "image")).toBe("x");
  });

  it("cuts a long name by bytes, between whole characters", () => {
    const long = baseName(`${"é".repeat(80)}.png`, PNG, "image");
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(BASE_NAME_MAX_BYTES);
    expect(long).toBe("é".repeat(50));
    expect(baseName(`${"😀".repeat(40)}.png`, PNG, "image")).toBe("😀".repeat(25));
  });

  it("falls back when nothing's left", () => {
    expect(baseName(".png", PNG, "image")).toBe("image");
    expect(baseName("///", PNG, "image")).toBe("image");
  });
});
