import { describe, expect, it } from "vitest";
import { encodeBase64, decodeBase64 } from "../../src/tools/base64/logic";
import { convertColor } from "../../src/tools/color/logic";
import { hashText } from "../../src/tools/hash/logic";
import { decodeHtmlEntities, encodeHtmlEntities } from "../../src/tools/html-entity/logic";
import { formatJson, minifyJson } from "../../src/tools/json/logic";
import { decodeJwt } from "../../src/tools/jwt/logic";
import { generateRandomStrings } from "../../src/tools/random/logic";
import { testRegex } from "../../src/tools/regex/logic";
import { parseTimestampInput } from "../../src/tools/timestamp/logic";
import { decodeUnicodeEscapes, encodeUnicodeEscapes } from "../../src/tools/unicode/logic";
import { decodeUrlComponent, encodeUrlComponent, parseUrlParams } from "../../src/tools/url/logic";

describe("MVP tool logic", () => {
  it("normalizes wrapped Base64 before padding and preserves a leading BOM", () => {
    expect(decodeBase64("QUJD\nRA==")).toBe("ABCD");
    expect(decodeBase64("QUJD\r\nRA")).toBe("ABCD");
    expect(decodeBase64(encodeBase64("\uFEFF你好"))).toBe("\uFEFF你好");
    expect(() => decodeBase64("A===")).toThrow();
  });

  it("round-trips empty keys, duplicate keys and a literal question mark", () => {
    expect(parseUrlParams("?=a&b=c&=&b=").query).toBe("=a&b=c&=&b=");
    expect(parseUrlParams("https://example.test/??a=1#hash").query).toBe("%3Fa=1");
  });

  it("advances zero-width matches by code point in Unicode mode", () => {
    expect(testRegex("(?=)", "gu", "😃").matches.map(m => m.index)).toEqual([0, 2]);
    expect(testRegex("(?=)", "g", "😃").matches.map(m => m.index)).toEqual([0, 1, 2]);
  });

  it("reports when more than 1000 matches are available", () => {
    expect(testRegex(".", "", "a".repeat(1000)).truncated).toBe(false);
    const result = testRegex(".", "", "a".repeat(1001));
    expect(result.truncated).toBe(true);
    expect(result.matches).toHaveLength(1000);
  });

  it("rejects invalid generator settings instead of silently changing them", () => {
    for (const [length, count] of [[0, 1], [513, 1], [1.5, 1], [1, 101], [1, 0]]) {
      expect(() => generateRandomStrings({ length, count, useDigits: true })).toThrow();
    }
  });

  it("encodes and decodes UTF-8 Base64", () => {
    expect(encodeBase64("你好 DevBox")).toBe("5L2g5aW9IERldkJveA==");
    expect(decodeBase64("5L2g5aW9IERldkJveA==")).toBe("你好 DevBox");
  });

  it("formats and minifies JSON", () => {
    expect(formatJson('{"name":"DevBox","items":[1,2]}')).toContain('\n  "name": "DevBox"');
    expect(minifyJson("{\n  \"ok\": true\n}")).toBe('{"ok":true}');
  });

  it("decodes JWT header and payload without verifying signature", () => {
    const token =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMiLCJpYXQiOjE3MDAwMDAwMDB9.signature";
    expect(decodeJwt(token).payload).toMatchObject({ sub: "123", iat: 1700000000 });
  });

  it("parses seconds and milliseconds timestamps", () => {
    expect(parseTimestampInput("1700000000").unit).toBe("seconds");
    expect(parseTimestampInput("1700000000000").unit).toBe("milliseconds");
  });

  it("encodes and decodes URL components and params", () => {
    expect(encodeUrlComponent("a b&c")).toBe("a%20b%26c");
    expect(decodeUrlComponent("a%20b%26c")).toBe("a b&c");
    expect(parseUrlParams("https://example.com?a=1&a=2&b=hello").rows).toEqual([
      { key: "a", value: "1" },
      { key: "a", value: "2" },
      { key: "b", value: "hello" }
    ]);
  });

  it("round-trips unicode escapes including emoji surrogate pairs", () => {
    expect(encodeUnicodeEscapes("A😀")).toBe("\\u0041\\ud83d\\ude00");
    expect(decodeUnicodeEscapes("\\u0041\\ud83d\\ude00")).toBe("A😀");
  });

  it("encodes and decodes HTML entities", () => {
    expect(encodeHtmlEntities("<span>你好</span>")).toContain("&lt;span&gt;");
    expect(decodeHtmlEntities("&lt;b&gt;DevBox&lt;/b&gt;")).toBe("<b>DevBox</b>");
  });

  it("tests regex matches and capture groups", () => {
    const result = testRegex("(dev)(box)", "gi", "DevBox devbox");
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].groups).toEqual(["Dev", "Box"]);
  });

  it("hashes text with MVP algorithms", () => {
    const hashes = hashText("devbox");
    expect(hashes.md5).toBe("fa5bd82b85b7050938e5d32966e4e99f");
    expect(hashes.sha256).toHaveLength(64);
    expect(hashes.sha512).toHaveLength(128);
  });

  it("generates batches of random strings from selected character sets", () => {
    const values = generateRandomStrings({ length: 8, count: 3, useLower: true });
    expect(values).toHaveLength(3);
    expect(values.every((value) => /^[a-z]{8}$/.test(value))).toBe(true);
  });

  it("converts HEX color to RGB and HSL", () => {
    const color = convertColor("#336699");
    expect(color.hex).toBe("#336699");
    expect(color.rgb).toEqual({ r: 51, g: 102, b: 153, a: 1 });
    expect(color.hsl).toMatchObject({ h: 210, s: 50, l: 40, a: 1 });
  });
});
