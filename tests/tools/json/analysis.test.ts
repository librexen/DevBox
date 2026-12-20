import { describe, expect, it } from "vitest";
import { analyzeJson, expandEmbedded } from "../../../src/tools/json/analysis";
import { formatJson, isValidJson, minifyJson } from "../../../src/tools/json/logic";

describe("tolerant JSON formatting", () => {
  it.each([
    ['{"a":1,"b":[2,3]', "缺少结束括号 }", "{"],
    ['{"a":[1,2}', "缺少结束括号 ]", "["],
    ['{"a":[1,2,"b":3}', "缺少结束括号 ]", "["],
    ['{"a":1,2],"b":3}', "缺少起始括号 [", "1"],
    ['"a":1,"b":3}', "缺少起始括号 {", '"'],
    ['{"a":"abc,"b":2}', "缺少结束双引号", '"'],
    ['{"a":"abc}', "缺少结束双引号", '"'],
    ['{"a:1,"b":2}', "缺少结束双引号", '"'],
    ['{"a: "one","b":2}', "缺少结束双引号", '"'],
    ['{a":"v","b":2}', "缺少起始双引号", 'a"'],
    ['{"a":hello world","b":2}', "缺少起始双引号", 'hello world"'],
    ['{"a":[{"b":"end}],"c":2}', "缺少结束双引号", '"'],
    ['{"a":1 "b":2}', "缺少逗号", '"'],
    ['{"a" 1,"b":2}', "缺少冒号", "1"],
    ['{"a":1,}', "不能有逗号", ","],
    ['{"a":01}', "无效的 JSON 值", "01"],
    ['{"a":true]', "括号不匹配", "]"]
  ])("keeps recoverable errors visible in %s", (input, message, token) => {
    const formatted = formatJson(input);
    expect(formatted).toContain('\n  "');
    expect(formatJson(formatted)).toBe(formatted);
    for (const text of [input, formatted]) {
      const { diagnostics } = analyzeJson(text);
      expect(diagnostics.map(d => d.message)).toEqual([expect.stringContaining(message)]);
      expect(text.slice(diagnostics[0].from, diagnostics[0].to)).toBe(token);
    }
    expect(isValidJson(input)).toBe(false);
  });

  it("indents later fields and counts independent errors, even on one line", () => {
    const input = '{"name":"DevBox,"items":[1,2,],"ok":true';
    const formatted = formatJson(input);
    expect(formatted).toBe('{\n  "name": "DevBox,\n  "items": [\n    1,\n    2,\n  ],\n  "ok": true');
    expect(analyzeJson(formatted).diagnostics).toHaveLength(3);
    expect(analyzeJson(input).diagnostics).toHaveLength(3);
  });

  it("avoids cascading diagnostics when a delimiter is lost inside a mixed array", () => {
    const log = '{"name":"hello there","items":["a","b",{"ok":true,"last":"end"}],"count":5}';
    for (const match of log.matchAll(/[{}\[\]",:]/g)) {
      const broken = log.slice(0, match.index) + log.slice(match.index! + 1);
      const formatted = formatJson(broken);
      expect(analyzeJson(broken).diagnostics, broken).toHaveLength(1);
      expect(analyzeJson(formatted).diagnostics, formatted).toHaveLength(1);
      expect(formatJson(formatted)).toBe(formatted);
    }
  });

  it("preserves duplicate keys, escapes, punctuation inside strings and exact number literals", () => {
    const input = String.raw`{"a":1234567890123456789,"a":1e-10,"b":[{},[],true,false,null,"x,}:\"\\\n\u0041","end\\"]}`;
    expect(analyzeJson(input).diagnostics).toEqual([]);
    expect(minifyJson(formatJson(input))).toBe(input);
  });
});

describe("embedded JSON preview", () => {
  it("keeps a form body intact and expands only the complete response value", () => {
    const request = { body: "bizContent=%7B%22list%22%3A%5B%5D%7D" };
    const body = { code: "1", data: { list: [{ isSuccess: true }] } };
    const input = JSON.stringify({ request, response: { body: JSON.stringify(body) } });
    for (const text of [input, formatJson(input)]) {
      const { embedded } = analyzeJson(text);
      expect(embedded.map(item => item.text)).toEqual([JSON.stringify(body)]);
      expect(JSON.parse(expandEmbedded(text, embedded))).toEqual({ request, response: { body } });
    }
  });

  it.each([
    "bizContent=%7B%7D",
    'bizContent={"id":1}',
    "mode=some+text&data=%5Btrue%2Cnull%5D",
    "%7B%22code%22%3A1%7D",
    'prefix {"ok":true}',
    '[{"ok":true}] suffix',
    '{"ok":true}{"extra":2}',
    '{"ok":true,}',
    "true",
    "null",
    "123"
  ])("does not expand non-JSON or partial values such as %s", (body) => {
    const input = JSON.stringify({ request: { body } });
    expect(analyzeJson(input).embedded).toEqual([]);
  });

  it("keeps valid embedded values available when other fields have invalid escapes", () => {
    const input = String.raw`{"url":"https\://example.com","request":{"body":"bizContent=%7B%7D"},"response":{"headers":{"policy":"connect-src \*"},"body":"{\"code\":\"1\",\"data\":{\"list\":[{\"id\":\"42\",\"isSuccess\":true}]}}"}}`;
    for (const text of [input, formatJson(input)]) {
      const { diagnostics, embedded } = analyzeJson(text);
      expect(diagnostics.map(d => text.slice(d.from, d.to))).toEqual(["\\:", "\\*"]);
      expect(embedded).toHaveLength(1);
      const preview = formatJson(expandEmbedded(text, embedded));
      expect(preview).toContain('"body": "bizContent=%7B%7D"');
      expect(preview).toContain('"isSuccess": true');
      expect(analyzeJson(preview).maxDepth).toBe(6);
    }
  });

  it("reports broken double escapes without offering to expand a repaired string", () => {
    const input = String.raw`{"response":{"body":"{\\"code\\":\\"1\\"}"}}`;
    for (const text of [input, formatJson(input)]) {
      const { diagnostics, embedded } = analyzeJson(text);
      expect(diagnostics.map(d => text.slice(d.from, d.to))).toEqual(['\\\\"']);
      expect(embedded).toEqual([]);
      expect(text).toContain(String.raw`"{\\"code\\":\\"1\\"}"`);
    }
  });

  it("decodes nested arrays and stringified JSON without interpreting form data, text or keys", () => {
    const data = {
      '{"key":0}': "true",
      body: JSON.stringify([{ nested: JSON.stringify({ n: 42 }) }]),
      again: JSON.stringify(JSON.stringify({ a: [] })),
      literal: "not a {json} value",
      invalid: "{broken}",
      query: "mode=some+text&data=%5Btrue%2Cnull%5D",
      url: "https://host/path?data=%7B%7D",
      number: "1234567890123456789",
      raw: '{"id":1234567890123456789}'
    };
    const input = JSON.stringify(data);
    const expanded = expandEmbedded(input, analyzeJson(input).embedded);
    expect(expanded).toContain('"id":1234567890123456789');
    expect(JSON.parse(expanded)).toEqual({
      ...data,
      body: [{ nested: { n: 42 } }],
      again: { a: [] },
      raw: JSON.parse(data.raw)
    });
  });
});
