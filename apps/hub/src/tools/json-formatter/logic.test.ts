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

  it("lays nested and empty objects and arrays out as JSON.stringify does", () => {
    const nested = '{"a":{},"b":[],"c":[{"d":[1,{"e":null}]}, [ ]],"f":"x"}';
    for (const indent of ["2", "4", "tab", "min"] as const) {
      const space = indent === "tab" ? "\t" : indent === "min" ? undefined : Number(indent);
      expect(formatJson(nested, indent), indent).toEqual({
        ok: true,
        text: JSON.stringify(JSON.parse(nested), null, space),
      });
    }
  });

  it("keeps every number, string and key as written, where a parsed value wouldn't", () => {
    expect(formatJson('{"id": 9007199254740993, "big": 1e400, "zero": -0.0}', "min")).toEqual({
      ok: true,
      text: '{"id":9007199254740993,"big":1e400,"zero":-0.0}',
    });
    expect(formatJson('["caf\\u00e9", "a\\"b, c:{}", "\\/"]', "min")).toEqual({
      ok: true,
      text: '["caf\\u00e9","a\\"b, c:{}","\\/"]',
    });
    expect(formatJson('{"a": 1, "a": 2}', "2")).toEqual({
      ok: true,
      text: '{\n  "a": 1,\n  "a": 2\n}',
    });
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
