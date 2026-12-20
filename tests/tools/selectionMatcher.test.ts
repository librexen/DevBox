import { describe, expect, it } from "vitest";
import { matchSelection, matchShortcut } from "../../src/tools/selectionMatcher";

describe("selection matcher", () => {
  it("matches valid JSON with high confidence", () => {
    const [match] = matchSelection('{"ok":true}');
    expect(match.toolId).toBe("json");
    expect(match.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it("matches JWT before generic Base64", () => {
    const token =
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature";
    const [match] = matchSelection(token);
    expect(match.toolId).toBe("jwt");
  });

  it("matches URLs to URL params when query values exist", () => {
    const url = "https://example.com/search?q=devbox";
    const [match] = matchSelection(url);
    expect(match.toolId).toBe("url-params");
    expect(matchShortcut(url).match?.toolId).toBe("http");
    expect(matchShortcut(" ?q=devbox ").match?.toolId).toBe("url-params");
  });

  it.each([
    ["#abc", "color"], ["&lt;", "html-entity"], ["\\u4f60", "unicode"],
    ["%20", "url-codec"], ["SGVsbG8gV29ybGQ=", "base64"]
  ])("keeps %s out of automatic shortcut imports", (input, tool) => {
    expect(matchSelection(input)[0].toolId).toBe(tool);
    expect(matchShortcut(input).match).toBeUndefined();
  });

  it("checks UTF-8 byte limits before trimming and normalizes mapped addresses", () => {
    const ip = "::ffff:127.0.0.1";
    expect(matchShortcut(ip.padEnd(64)).match?.input).toBe("127.0.0.1");
    expect(matchShortcut(ip.padEnd(65)).match).toBeUndefined();
    expect(matchShortcut("😀".repeat(16384)).tooLong).toBe(false);
    expect(matchShortcut("😀".repeat(16384) + " ").tooLong).toBe(true);
  });

  it("matches timestamps", () => {
    const [match] = matchSelection("1700000000000");
    expect(match.toolId).toBe("timestamp");
  });

  it("does not match text above the size limit", () => {
    expect(matchSelection("x".repeat(200_000))).toEqual([]);
  });
});
