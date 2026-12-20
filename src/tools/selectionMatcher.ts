import { decodeBase64 } from "./base64/logic";
import { parseColor } from "./color/logic";
import { importCurl, isHttpUrl } from "./http/logic";
import { parseAddress } from "./ip/logic";
import { isValidJson } from "./json/logic";
import { decodeJwt } from "./jwt/logic";
import { endpoint } from "./tcp/logic";
import { parseTimestampInput } from "./timestamp/logic";
import type { SelectionMatch } from "./types";
import { hasUrlScheme, parseUrlParams } from "./url/logic";

const MAX_SELECTION_BYTES = 64 * 1024;

function selectionSize(text: string) {
  // UTF-8 takes at least one byte per UTF-16 code unit.
  return text.length > MAX_SELECTION_BYTES ? text.length : new TextEncoder().encode(text).length;
}

// A failed parse rules out just this candidate, not other formats.
function canParse(parse: (input: string) => unknown, input: string) {
  try {
    parse(input);
    return true;
  } catch {
    return false;
  }
}

function hasParams(input: string) {
  if (!input.includes("=") || !(hasUrlScheme(input) || input.startsWith("?") || input.includes("&"))) return false;
  try {
    return parseUrlParams(input).rows.length > 0;
  } catch {
    return false;
  }
}

function rankMatches(text: string, size: number, scope: "all" | "shortcut"): SelectionMatch[] {
  if (size > MAX_SELECTION_BYTES) return [];
  const input = text.trim();
  if (!input) return [];

  const matches: SelectionMatch[] = [];
  function add(toolId: string, confidence: number, reason: string, value = input) {
    matches.push({ toolId, confidence, input: value, reason });
  }

  if (/^[\[{]/.test(input) && isValidJson(input)) {
    add("json", 0.98, "选中文本是合法 JSON");
  }
  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(input) && canParse(decodeJwt, input)) {
    add("jwt", 0.96, "三段式 JWT，header 和 payload 可解码为 JSON");
  }
  if (size <= 64) {
    const address = parseAddress(input);
    if (address) add("ip", 0.95, "选中文本是 IP 地址", address.ip);
    if (/^\d{10}(\d{3})?$/.test(input) && canParse(parseTimestampInput, input)) {
      add("timestamp", 0.9, "数字长度符合秒级或毫秒级时间戳");
    }
  }
  if (/^curl\s/.test(input) && canParse(importCurl, input)) {
    add("http", 0.97, "cURL 请求");
  } else if (isHttpUrl(input) && !/\s/.test(input)) {
    add("http", 0.85, "HTTP 地址");
  }
  if (size <= 300 && endpoint(input)) add("tcp", 0.93, "主机和端口");
  if (hasParams(input)) add("url-params", 0.92, "包含可解析的 URL query 参数");

  // These lower-confidence formats must not change which tool the shortcut opens.
  if (scope === "all") {
    if (hasUrlScheme(input) || /%[0-9a-fA-F]{2}/.test(input)) {
      add("url-codec", 0.78, "看起来像 URL 或已编码 URL 片段");
    }
    if (/\\u[0-9a-fA-F]{4}/.test(input)) add("unicode", 0.82, "包含 Unicode escape 序列");
    if (/&(#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/.test(input)) add("html-entity", 0.82, "包含 HTML 实体");
    if (size <= 128 && /^(#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(|hsla?\()/i.test(input)
        && canParse(parseColor, input)) {
      add("color", 0.86, "颜色值可转换为 HEX/RGB/HSL");
    }
    if (input.length >= 12 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(input) && canParse(decodeBase64, input)) {
      add("base64", 0.55, "符合 Base64 字符集和长度特征");
    }
  }
  return matches.sort((a, b) => b.confidence - a.confidence);
}

export function matchSelection(text: string): SelectionMatch[] {
  return rankMatches(text, selectionSize(text), "all");
}

export function matchShortcut(text: string) {
  const size = selectionSize(text);
  const matches = rankMatches(text, size, "shortcut");
  // A URL containing query parameters is still a request. Bare queries open the table.
  const match = matches.find(item => item.toolId === "http") ??
    matches.find(item => item.confidence >= 0.9 && (item.toolId !== "url-params" ||
      /^\??[^\s?&=]+=[^\s]*$/.test(item.input)));
  return { match, tooLong: size > MAX_SELECTION_BYTES };
}
