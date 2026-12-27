import { describe, expect, it } from "vitest";
import { mutedName } from "./logic.ts";

describe("mutedName", () => {
  it("names the new video after the old, in the container written", () => {
    expect(mutedName("party.MOV", "mp4")).toBe("party-muted.mp4");
    expect(mutedName("party.mkv", "webm")).toBe("party-muted.webm");
  });
});
