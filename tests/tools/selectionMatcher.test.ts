import { describe, expect, it } from "vitest";
import { matchSelection } from "../../src/tools/selectionMatcher";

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
    const [match] = matchSelection("https://example.com/search?q=devbox");
    expect(match.toolId).toBe("url-params");
  });

  it("matches timestamps", () => {
    const [match] = matchSelection("1700000000000");
    expect(match.toolId).toBe("timestamp");
  });

  it("does not match text above the size limit", () => {
    expect(matchSelection("x".repeat(200_000))).toEqual([]);
  });
});
