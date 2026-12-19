export const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type Pair = [string, string];
export interface Draft {
  method: string;
  url: string;
  headers: Pair[];
  body: string;
  timeout: string;
}

export interface HttpResponse {
  status: number;
  reason: string;
  headers: Pair[];
  body: string;
  bytes: number;
  truncated: boolean;
  elapsedMs: number;
}

export function emptyDraft(url = ""): Draft {
  return { method: "GET", url, headers: [], body: "", timeout: "10000" };
}

export function parseQuery(url: string): Pair[] {
  const base = url.split("#", 1)[0];
  const start = base.indexOf("?");
  return start < 0 ? [] : Array.from(new URLSearchParams(base.slice(start)));
}

export function setQuery(url: string, rows: Pair[]) {
  const base = url.split(/[?#]/, 1)[0];
  const hash = url.includes("#") ? url.slice(url.indexOf("#")) : "";
  const query = new URLSearchParams(rows).toString();
  return base + (query ? "?" + query : "") + hash;
}

export function isHttpUrl(value: string) {
  if (!/^https?:\/\/[^\s/]/i.test(value) || /[\r\n\t]/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function prepareRequest(draft: Draft) {
  if (!methods.some(m => m === draft.method)) throw new Error("不支持的 HTTP 方法");
  const url = draft.url.trim();
  if (!isHttpUrl(url)) throw new Error("请输入完整的 http:// 或 https:// 地址，网址中不能包含账号密码");
  if (draft.headers.some(([key, value]) => !key.trim() && value)) throw new Error("请填写请求头名称");
  const headers: Pair[] = draft.headers.filter(([key]) => key.trim()).map(([key, value]) => [key.trim(), value]);
  if (headers.length > 128) throw new Error("请求头不能超过 128 项");
  if (headers.some(([key, value]) => !/^[!#$%&'*+.^_\x60|~0-9a-z-]+$/i.test(key) || /[\x00-\x08\x0a-\x1f\x7f]/.test(value))) {
    throw new Error("请求头格式无效，请检查名称和值");
  }
  if (headers.some(([key]) => /^(content-length|transfer-encoding)$/i.test(key))) {
    throw new Error("请移除 Content-Length 和 Transfer-Encoding，请求长度由客户端计算");
  }
  const timeoutMs = Number(draft.timeout);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) throw new Error("超时时间应为 1 至 60000 毫秒");
  if (new TextEncoder().encode(draft.body).length > 2 * 1024 * 1024) throw new Error("请求体不能超过 2 MiB");
  return { url, method: draft.method, headers, body: draft.body || null, timeoutMs };
}

// Read quoted arguments and line continuations only. Never evaluate a shell command.
function splitCommand(input: string) {
  const words: string[] = [];
  let word = "";
  let quote = "";
  let started = false;
  const source = input.replace(/\r\n/g, "\n").trim();
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\\" && quote !== "'") {
      const next = source[++i];
      if (!next) throw new Error("cURL 末尾缺少参数");
      if (next === "\n") continue;
      if (quote && !['"', "\\", "$", "\x60"].includes(next)) word += "\\";
      word += next;
    } else if (quote) {
      if (ch === quote) quote = "";
      else word += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (started) words.push(word);
      started = false;
      word = "";
      continue;
    } else {
      word += ch;
    }
    started = true;
  }
  if (quote) throw new Error("cURL 引号未闭合");
  if (started) words.push(word);
  return words;
}

export function importCurl(input: string): Draft {
  const args = splitCommand(input);
  if (args[0] !== "curl") throw new Error("请粘贴以 curl 开头的命令");
  const draft = emptyDraft();
  const data: string[] = [];
  let method = "";
  let json = false;
  for (let i = 1; i < args.length; i++) {
    const token = args[i];
    const opt = token.startsWith("--") ? token.split("=", 1)[0] : token.slice(0, 2);
    function value() {
      if (token.length > opt.length) return token.slice(opt.length + (opt.startsWith("--") ? 1 : 0));
      if (++i >= args.length) throw new Error(opt + " 缺少参数");
      return args[i];
    }
    if (["-s", "-S", "-sS", "--silent", "--show-error", "-i", "--include", "--globoff"].includes(token)) continue;
    if (opt === "-X" || opt === "--request") method = value().toUpperCase();
    else if (token === "-I" || token === "--head") method = "HEAD";
    else if (opt === "-H" || opt === "--header") {
      const line = value();
      const colon = line.indexOf(":");
      if (colon < 1) throw new Error("请求头应使用 名称: 值 格式");
      draft.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
    } else if (["--data", "-d", "--data-raw", "--data-binary", "--json"].includes(opt)) {
      const body = value();
      if (opt !== "--data-raw" && body.startsWith("@")) throw new Error("不支持从文件读取数据，请直接粘贴请求体");
      json ||= opt === "--json";
      data.push(body);
    } else if (opt === "-m" || opt === "--max-time") {
      draft.timeout = String(Math.round(Number(value()) * 1000));
    } else if (opt === "-A" || opt === "--user-agent") {
      draft.headers.push(["User-Agent", value()]);
    } else if (opt === "-b" || opt === "--cookie") {
      const cookie = value();
      if (!cookie.includes("=")) throw new Error("不支持读取 Cookie 文件");
      draft.headers.push(["Cookie", cookie]);
    } else if (opt === "--url" || !token.startsWith("-")) {
      if (draft.url) throw new Error("每次只能导入一个请求");
      draft.url = opt === "--url" ? value() : token;
    } else {
      throw new Error("暂不支持此 cURL 参数：" + opt);
    }
  }
  draft.method = method || (data.length ? "POST" : "GET");
  draft.body = data.join("&");
  if (data.length && !draft.headers.some(([key]) => /^content-type$/i.test(key))) {
    draft.headers.push(["Content-Type", json ? "application/json" : "application/x-www-form-urlencoded"]);
  }
  if (json && !draft.headers.some(([key]) => /^accept$/i.test(key))) draft.headers.push(["Accept", "application/json"]);
  // cURL uses an empty header to suppress a built-in default.
  draft.headers = draft.headers.filter(([key, value]) => value || !/^content-type$/i.test(key));
  prepareRequest(draft);
  return draft;
}

function quote(value: string) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

export function exportCurl(draft: Draft) {
  const { method, headers, url, body, timeoutMs } = prepareRequest(draft);
  const flag = method === "HEAD" && !body ? "--head" : "-X " + method;
  const lines = ["curl --globoff " + flag + " " + quote(url), "--max-time " + timeoutMs / 1000];
  for (const [key, value] of headers) lines.push("-H " + quote(key + ": " + value));
  if (body) {
    if (!headers.some(([key]) => /^content-type$/i.test(key))) lines.push("-H 'Content-Type:'");
    lines.push("--data-raw " + quote(body));
  }
  return lines.join(" \\\n  ");
}
