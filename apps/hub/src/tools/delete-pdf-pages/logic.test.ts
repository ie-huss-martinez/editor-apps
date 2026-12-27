import { describe, expect, it } from "vitest";
import { keepPages } from "./logic.ts";

describe("keepPages", () => {
  it("keeps the pages not listed, in order", () => {
    expect(keepPages("a", 4, [2, 3])).toEqual({
      ok: true,
      pages: [
        { source: "a", pageIndex: 0 },
        { source: "a", pageIndex: 3 },
      ],
    });
  });

  it("refuses to delete every page", () => {
    expect(keepPages("a", 2, [1, 2])).toMatchObject({ ok: false });
  });
});
