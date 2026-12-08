import { describe, expect, it } from "vitest";
import { formatJson } from "./logic.ts";

describe("formatJson", () => {
  const json = '{"a":[1,2],"b":"x"}';

  it("lays JSON out with two or four spaces, or tabs", () => {
    expect(formatJson(json, "2")).toEqual({
      ok: true,
      text: '{\n  "a": [\n    1,\n    2\n  ],\n  "b": "x"\n}',
    });
    expect(formatJson('{"a":1}', "4")).toEqual({ ok: true, text: '{\n    "a": 1\n}' });
    expect(formatJson('{"a":1}', "tab")).toEqual({ ok: true, text: '{\n\t"a": 1\n}' });
  });

  it("minifies JSON onto one line", () => {
    expect(formatJson('{\n  "a" : [ 1, 2 ]\n}', "min")).toEqual({ ok: true, text: '{"a":[1,2]}' });
  });

  it("formats any JSON value, not only objects", () => {
    expect(formatJson(" [true, null, 1.5] ", "min")).toEqual({ ok: true, text: "[true,null,1.5]" });
    expect(formatJson('"text"', "2")).toEqual({ ok: true, text: '"text"' });
  });

  it("gives nothing for nothing, or only spaces", () => {
    expect(formatJson("", "2")).toEqual({ ok: true, text: "" });
    expect(formatJson(" \n\t", "2")).toEqual({ ok: true, text: "" });
  });

  it("says why text isn't JSON", () => {
    for (const text of ['{"a":', "{a: 1}", "[1,]", "'single'"]) {
      const result = formatJson(text, "2");
      expect(result.ok, text).toBe(false);
      if (!result.ok) expect(result.error, text).not.toBe("");
    }
  });
});
