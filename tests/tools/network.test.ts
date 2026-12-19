import { describe, expect, it } from "vitest";
import { emptyDraft, exportCurl, importCurl, parseQuery, prepareRequest, setQuery } from "../../src/tools/http/logic";
import { endpoint, hostName } from "../../src/tools/tcp/logic";
import { matchSelection } from "../../src/tools/selectionMatcher";

describe("HTTP request editor", () => {
  it("keeps the second question mark and explicit empty pairs in query data", () => {
    const url = "https://example.test/??name=1&=#hash";
    expect(parseQuery(url)).toEqual([["?name", "1"], ["", ""]]);
    expect(setQuery(url, parseQuery(url))).toBe("https://example.test/?%3Fname=1&=#hash");
  });

  it("validates the same header limits as the desktop command", () => {
    const draft = emptyDraft("https://example.test");
    expect(() => prepareRequest({ ...draft, headers: Array(129).fill(["X-Test", "1"]) })).toThrow(/128/);
    expect(() => prepareRequest({ ...draft, headers: [["X-Test", "a\u000bb"]] })).toThrow();
    expect(() => prepareRequest({ ...draft, headers: [["X-Test", "a\tb"]] })).not.toThrow();
  });

  it("keeps duplicate query keys and the fragment when editing", () => {
    const url = "http://localhost:8080/a?q=a%2Bb&q=%E4%BD%A0#fragment";
    const query = parseQuery(url);
    expect(query).toEqual([["q", "a+b"], ["q", "你"]]);
    expect(setQuery(url, [...query, ["empty", ""]])).toBe(url.replace("#", "&empty=#"));
    expect(setQuery(url, [])).toBe("http://localhost:8080/a#fragment");
  });

  it("handles common multiline cURL, duplicate headers and embedded quotes", () => {
    const command = "curl 'https://example.test/?q=a%20b' \\\n  -XPUT -H 'X-One: a:b' -H \"X-One: 2\" --data-raw '{\"msg\":\"it'\\''s ok\"}'";
    const request = importCurl(command);
    expect(request.method).toBe("PUT");
    expect(request.headers.slice(0, 2)).toEqual([["X-One", "a:b"], ["X-One", "2"]]);
    expect(request.body).toBe("{\"msg\":\"it's ok\"}");
    expect(importCurl(exportCurl(request))).toEqual(request);
  });

  it("infers POST and JSON headers without running commands", () => {
    const request = importCurl("curl --json '{\"text\":\"$(date)\"}' --url=http://localhost -m 1.5");
    expect(request.method).toBe("POST");
    expect(request.body).toContain("$(date)");
    expect(request.timeout).toBe("1500");
    expect(request.headers).toContainEqual(["Content-Type", "application/json"]);
    expect(importCurl(exportCurl(request))).toEqual(request);
  });

  it("rejects files, invalid addresses, multiple URLs, unsupported options and malformed quotes", () => {
    for (const command of ["curl file:///foo", "curl https://a -d @secret", "curl https://a https://b",
      "curl https://a --config test", "curl 'http://a", "curl http://a -H"]) {
      expect(() => importCurl(command)).toThrow();
    }
    const draft = emptyDraft("https://example.test");
    expect(() => prepareRequest({ ...draft, headers: [["X-Test", "ok\nBad: 1"]] })).toThrow();
    expect(() => prepareRequest({ ...draft, timeout: "0" })).toThrow();
  });

  it("recognizes URLs and cURL as prefill candidates", () => {
    expect(matchSelection("https://host.test/path?q=123").some(m => m.toolId === "http")).toBe(true);
    expect(matchSelection("curl -X POST https://host.test")[0].toolId).toBe("http");
    expect(matchSelection("curl -d @secret https://host.test").some(m => m.toolId === "http")).toBe(false);
  });
});

describe("TCP input", () => {
  it("only removes brackets from IPv6 literals and rejects unsupported scope IDs", () => {
    expect(hostName("[::1]")).toBe("::1");
    expect(hostName("fe80::1%en0")).toBe("");
    expect(endpoint("[face]:443")).toBeNull();
    expect(endpoint("[::1%en0]:443")).toBeNull();
  });

  it("recognizes endpoints without mistaking IPv6 or URLs for a host and port", () => {
    expect(endpoint("tcp://[::1]:8080")).toEqual({host: "::1", port: "8080"});
    expect(endpoint("localhost:443")).toEqual({host: "localhost", port: "443"});
    expect(hostName("2001:db8::1")).toBe("2001:db8::1");
    expect(matchSelection("localhost:5432")[0].toolId).toBe("tcp");
    for (const value of ["invalid host:88", "a:0", "host:65536", "http://host:80", "::1:443", "a:80-82"]) {
      expect(endpoint(value)).toBeNull();
    }
  });
});
