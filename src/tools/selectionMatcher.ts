import { decodeBase64 } from "./base64/logic";
import { parseColor } from "./color/logic";
import { importCurl, isHttpUrl } from "./http/logic";
import { parseAddress } from "./ip/logic";
import { parseJson } from "./json/logic";
import { decodeJwt } from "./jwt/logic";
import { endpoint } from "./tcp/logic";
import { parseTimestampInput } from "./timestamp/logic";
import { parseUrlParams } from "./url/logic";
import type { SelectionMatch, ToolMatcher } from "./types";

const MAX_SELECTION_BYTES = 64 * 1024;

const matchers: ToolMatcher[] = [
  {
    id: "json",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      if (!/^[\[{]/.test(trimmed)) return null;
      const parsed = parseJson(trimmed);
      return parsed.ok
        ? { toolId: "json", confidence: 0.98, input: trimmed, reason: "选中文本是合法 JSON" }
        : null;
    }
  },
  {
    id: "jwt",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(trimmed)) return null;
      try {
        decodeJwt(trimmed);
        return { toolId: "jwt", confidence: 0.96, input: trimmed, reason: "三段式 JWT，header 和 payload 可解码为 JSON" };
      } catch {
        return null;
      }
    }
  },
  {
    id: "ip",
    maxInputBytes: 64,
    match(text) {
      const address = parseAddress(text);
      return address
        ? { toolId: "ip", confidence: 0.95, input: address.ip, reason: "选中文本是 IP 地址" }
        : null;
    }
  },
  {
    id: "http",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const input = text.trim();
      if (/^curl\s/.test(input)) {
        try {
          importCurl(input);
          return { toolId: "http", confidence: 0.97, input, reason: "cURL 请求" };
        } catch {
          return null;
        }
      }
      return isHttpUrl(input) && !/\s/.test(input)
        ? { toolId: "http", confidence: 0.85, input, reason: "HTTP 地址" }
        : null;
    }
  },
  {
    id: "tcp",
    maxInputBytes: 300,
    match(text) {
      return endpoint(text)
        ? { toolId: "tcp", confidence: 0.93, input: text.trim(), reason: "主机和端口" }
        : null;
    }
  },
  {
    id: "url-params",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      if (!trimmed.includes("=")) return null;
      if (!/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) && !trimmed.startsWith("?") && !trimmed.includes("&")) {
        return null;
      }
      let parsed;
      try {
        parsed = parseUrlParams(trimmed);
      } catch {
        return null;
      }
      return parsed.rows.length
        ? { toolId: "url-params", confidence: 0.92, input: trimmed, reason: "包含可解析的 URL query 参数" }
        : null;
    }
  },
  {
    id: "url-codec",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) || /%[0-9a-fA-F]{2}/.test(trimmed)) {
        return { toolId: "url-codec", confidence: 0.78, input: trimmed, reason: "看起来像 URL 或已编码 URL 片段" };
      }
      return null;
    }
  },
  {
    id: "timestamp",
    maxInputBytes: 64,
    match(text) {
      const trimmed = text.trim();
      if (!/^\d{10}(\d{3})?$/.test(trimmed)) return null;
      try {
        parseTimestampInput(trimmed);
        return { toolId: "timestamp", confidence: 0.9, input: trimmed, reason: "数字长度符合秒级或毫秒级时间戳" };
      } catch {
        return null;
      }
    }
  },
  {
    id: "unicode",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      return /\\u[0-9a-fA-F]{4}/.test(trimmed)
        ? { toolId: "unicode", confidence: 0.82, input: trimmed, reason: "包含 Unicode escape 序列" }
        : null;
    }
  },
  {
    id: "html-entity",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      return /&(#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/.test(trimmed)
        ? { toolId: "html-entity", confidence: 0.82, input: trimmed, reason: "包含 HTML 实体" }
        : null;
    }
  },
  {
    id: "color",
    maxInputBytes: 128,
    match(text) {
      const trimmed = text.trim();
      if (!/^(#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(|hsla?\()/i.test(trimmed)) return null;
      try {
        parseColor(trimmed);
        return { toolId: "color", confidence: 0.86, input: trimmed, reason: "颜色值可转换为 HEX/RGB/HSL" };
      } catch {
        return null;
      }
    }
  },
  {
    id: "base64",
    maxInputBytes: MAX_SELECTION_BYTES,
    match(text) {
      const trimmed = text.trim();
      if (trimmed.length < 12 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(trimmed)) return null;
      try {
        decodeBase64(trimmed);
        return { toolId: "base64", confidence: 0.55, input: trimmed, reason: "符合 Base64 字符集和长度特征" };
      } catch {
        return null;
      }
    }
  }
];

function selectionSize(text: string) {
  // UTF-8 takes at least one byte per UTF-16 code unit.
  return text.length > MAX_SELECTION_BYTES ? text.length : new TextEncoder().encode(text).length;
}

function rankMatches(text: string, byteLength: number, candidates: ToolMatcher[]) {
  if (byteLength > MAX_SELECTION_BYTES || !text.trim()) return [];

  return candidates
    .filter((matcher) => byteLength <= matcher.maxInputBytes)
    .map((matcher) => matcher.match(text))
    .filter((match): match is SelectionMatch => Boolean(match))
    .sort((a, b) => b.confidence - a.confidence);
}

export function matchSelection(text: string): SelectionMatch[] {
  return rankMatches(text, selectionSize(text), matchers);
}

const shortcutMatchers = matchers.filter(({ id }) =>
  ["json", "jwt", "timestamp", "url-params", "ip", "http", "tcp"].includes(id)
);

export function matchShortcut(text: string) {
  const size = selectionSize(text);
  const matches = rankMatches(text, size, shortcutMatchers);
  // A URL containing query parameters is still a request. Bare queries open the table.
  const match = matches.find(item => item.toolId === "http") ??
    matches.find(item => item.confidence >= 0.9 && (item.toolId !== "url-params" ||
      /^\??[^\s?&=]+=[^\s]*$/.test(text.trim())));
  return { match, tooLong: size > MAX_SELECTION_BYTES };
}
