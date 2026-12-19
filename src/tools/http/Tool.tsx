import { copyText } from "../../shared/clipboard";
import { ArrowDownToLine, Check, Copy, Inbox, LoaderCircle, Send, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatJson } from "../json/logic";
import { desktopRequest, elapsed, errorText } from "../network";
import type { ToolViewProps } from "../types";
import {
  emptyDraft, exportCurl, importCurl, methods, parseQuery, prepareRequest, setQuery,
  type Draft, type HttpResponse, type Pair
} from "./logic";
import "../network.css";

type Panel = "参数" | "请求头" | "请求体" | "cURL";

function Pairs({ rows, onChange, headers }: { rows: Pair[]; onChange: (rows: Pair[]) => void; headers: boolean }) {
  const name = headers ? "请求头" : "参数";
  function edit(index: number, col: number, value: string) {
    const next = rows.slice();
    const row: Pair = [...(rows[index] ?? ["", ""])];
    row[col] = value;
    next[index] = row;
    if (!row[0] && !row[1]) next.splice(index, 1);
    onChange(next);
  }
  return (
    <div className="http-pairs">
      {[...rows, ["", ""]].map(([key, value], i) => (
        <div key={i}>
          <input autoComplete="off" aria-label={name + "名 " + (i + 1)} value={key} placeholder={headers ? "请求头名称" : "参数名"}
            onChange={e => edit(i, 0, e.currentTarget.value)} />
          <input autoComplete="off" aria-label={name + "值 " + (i + 1)} value={value} placeholder="值"
            onChange={e => edit(i, 1, e.currentTarget.value)} />
          {i < rows.length && <button type="button" aria-label={"删除" + name + " " + (i + 1)}
            onClick={() => onChange(rows.filter((_, index) => index !== i))}><X /></button>}
        </div>
      ))}
    </div>
  );
}

function CopyButton({ value }: { value: string }) {
  const [state, setState] = useState("复制");
  useEffect(() => setState("复制"), [value]);
  useEffect(() => {
    if (state === "复制") return;
    const timer = setTimeout(() => setState("复制"), 1600);
    return () => clearTimeout(timer);
  }, [state]);
  async function copy() {
    try {
      await copyText(value);
      setState("已复制");
    } catch {
      setState("复制失败");
    }
  }
  return <button type="button" disabled={!value} onClick={copy}>{state === "已复制" ? <Check /> : <Copy />}{state}</button>;
}

function ResponseView({ response }: { response: HttpResponse }) {
  const [headers, setHeaders] = useState(false);
  const [raw, setRaw] = useState(false);
  const formatted = useMemo(() => {
    if (response.truncated || response.bytes > 256 * 1024 || !/^\s*[[{]/.test(response.body)) return;
    try {
      JSON.parse(response.body);
      return formatJson(response.body);
    } catch {
      return;
    }
  }, [response]);
  const value = headers ? response.headers.map(pair => pair.join(": ")).join("\n")
    : raw ? response.body : formatted ?? response.body;
  const size = response.bytes < 1024 ? response.bytes + " B" : (response.bytes / 1024).toFixed(1) + " KiB";
  return (
    <>
      <div className="net-bar">
        <button type="button" aria-pressed={!headers} onClick={() => setHeaders(false)}>响应体</button>
        <button type="button" aria-pressed={headers} onClick={() => setHeaders(true)}>响应头</button>
        <span className="net-spacer" />
        {!headers && formatted && <button type="button" onClick={() => setRaw(!raw)}>{raw ? "格式化" : "原文"}</button>}
        <CopyButton value={value} />
      </div>
      <div className="http-status" role="status">
        <strong className={response.status >= 400 ? "net-failed" : response.status < 300 ? "net-success" : ""}>
          {response.status} {response.reason}
        </strong>
        <span>{elapsed(response.elapsedMs)}</span>
        <span>{response.truncated ? "仅显示前 2 MiB" : size}</span>
      </div>
      <pre className="http-output" tabIndex={0}>{value || (headers ? "无响应头" : "响应体为空")}</pre>
    </>
  );
}

function initialDraft(input: unknown): Draft {
  if (typeof input !== "string") return emptyDraft();
  return /^curl\s/.test(input) ? importCurl(input) : emptyDraft(input);
}

export default function HttpTool({ initialInput }: ToolViewProps) {
  const [draft, setDraft] = useState(() => initialDraft(initialInput));
  const [panel, setPanel] = useState<Panel>("参数");
  const [curl, setCurl] = useState("");
  const [response, setResponse] = useState<HttpResponse>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const query = useMemo(() => parseQuery(draft.url), [draft.url]);

  function edit(fields: Partial<Draft>) {
    setDraft({ ...draft, ...fields });
    setError("");
    setResponse(undefined);
  }

  function loadCurl(input: string) {
    try {
      const request = importCurl(input);
      edit(request);
      setPanel(request.body ? "请求体" : request.headers.length ? "请求头" : "参数");
      setCurl("");
    } catch (e) {
      setError(errorText(e));
    }
  }

  function generateCurl() {
    try {
      setCurl(exportCurl(draft));
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function send() {
    if (busy || panel === "cURL") return;
    setError("");
    setResponse(undefined);
    try {
      const request = prepareRequest(draft);
      setBusy(true);
      setResponse(await desktopRequest<HttpResponse>("send_http_request", { request }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function formatBody() {
    try {
      JSON.parse(draft.body);
      const headers = draft.headers.some(([key]) => /^content-type$/i.test(key)) ? draft.headers
        : [...draft.headers, ["Content-Type", "application/json"] as Pair];
      edit({ body: formatJson(draft.body), headers });
    } catch {
      setError("请输入有效的 JSON 请求体");
    }
  }

  return (
    <section className="tool-panel net-tool http-tool" aria-label="HTTP 请求">
      <form className="http-address" autoComplete="off" onSubmit={e => { e.preventDefault(); void send(); }}>
        <select aria-label="请求方法" disabled={busy} value={draft.method} onChange={e => edit({ method: e.target.value })}>
          {methods.map(method => <option key={method}>{method}</option>)}
        </select>
        <input aria-label="请求地址" value={draft.url} spellCheck={false} disabled={busy}
          placeholder="输入 URL 或粘贴 cURL" onChange={e => edit({ url: e.target.value })}
          onPaste={event => {
            const input = event.clipboardData.getData("text").trim();
            if (/^curl\s/.test(input)) {
              event.preventDefault();
              loadCurl(input);
            }
          }} />
        <button type="submit" className="primary" disabled={busy || panel === "cURL"}>
          {busy ? <LoaderCircle className="net-spin" /> : <Send />}{busy ? "发送中" : "发送"}
        </button>
        <button type="button" aria-label="清空请求" title="清空请求" disabled={busy} onClick={() => {
          edit(emptyDraft()); setCurl(""); setPanel("参数");
        }}><Trash2 /></button>
      </form>
      <div className="http-card">
        <div className="net-bar">
          {(["参数", "请求头", "请求体", "cURL"] as const).map(tab => (
            <button key={tab} type="button" aria-pressed={panel === tab} onClick={() => setPanel(tab)}>
              {tab}
              {tab === "参数" && query.length > 0 && <small>{query.length}</small>}
              {tab === "请求头" && draft.headers.length > 0 && <small>{draft.headers.length}</small>}
              {tab === "请求体" && draft.body && <small>•</small>}
            </button>
          ))}
          <span className="net-spacer" />
          <label className="http-timeout">超时
            <input aria-label="超时毫秒" inputMode="numeric" value={draft.timeout} disabled={busy}
              onChange={e => edit({ timeout: e.target.value })} /> ms
          </label>
        </div>
        <fieldset className="http-editor" disabled={busy} autoCapitalize="off" spellCheck={false}>
          {panel === "参数" && <Pairs rows={query} headers={false} onChange={rows => edit({ url: setQuery(draft.url, rows) })} />}
          {panel === "请求头" && <Pairs rows={draft.headers} headers onChange={headers => edit({ headers })} />}
          {panel === "请求体" && <>
            <textarea aria-label="请求体内容" value={draft.body} placeholder="输入 JSON、表单数据或原始文本"
              onChange={e => edit({ body: e.target.value })} />
            <div className="net-actions">
              <button type="button" disabled={!draft.body} onClick={formatBody}>格式化 JSON</button>
              <span>格式化时自动补充 JSON 类型请求头</span>
            </div>
          </>}
          {panel === "cURL" && <>
            <textarea aria-label="cURL 命令" placeholder="粘贴 cURL，或从当前请求生成命令" value={curl}
              onChange={e => { setCurl(e.target.value); setError(""); }} />
            <div className="net-actions">
              <button type="button" className="primary" disabled={!curl.trim()} onClick={() => loadCurl(curl)}><ArrowDownToLine />导入请求</button>
              <button type="button" onClick={generateCurl}>生成 cURL</button>
              <CopyButton value={curl} />
            </div>
          </>}
        </fieldset>
      </div>
      <div className="http-card http-response">
        {response && !error ? <ResponseView response={response} /> : (
          <div className="net-empty">
            {error ? <span role="alert" className="net-failed">{error}</span> :
              busy ? <><LoaderCircle className="net-spin" />正在等待响应…</> : <><Inbox />发送请求后，这里会显示响应</>}
          </div>
        )}
      </div>
    </section>
  );
}
