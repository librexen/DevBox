import { AlertCircle, Cable, CheckCircle2, LoaderCircle, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { ToolViewProps } from "../types";
import { desktopRequest, elapsed, errorText } from "../network";
import { endpoint, hostName, type TcpResult } from "./logic";
import "../network.css";

export default function TcpTool({ initialInput }: ToolViewProps) {
  const [initial] = useState(() => endpoint(String(initialInput ?? "")));
  const [host, setHost] = useState(initial?.host ?? "");
  const [port, setPort] = useState(initial?.port ?? "");
  const [timeout, setTimeoutValue] = useState("3000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<TcpResult>();

  function clear() {
    setResult(undefined);
    setError("");
  }

  function splitEndpoint(value: string) {
    const pair = endpoint(value);
    if (pair) {
      setHost(pair.host);
      setPort(pair.port);
    }
    return pair;
  }

  async function check() {
    if (busy) return;
    clear();
    const pair = splitEndpoint(host);
    const target = pair?.host ?? hostName(host);
    const targetPort = pair?.port ?? port;
    if (!target) return setError("请输入域名、IPv4 或 IPv6 地址，无需填写协议和路径");
    if (!/^\d+$/.test(targetPort) || Number(targetPort) < 1 || Number(targetPort) > 65535) return setError("端口范围为 1 至 65535");
    if (!/^\d+$/.test(timeout) || Number(timeout) < 1 || Number(timeout) > 60000) return setError("超时时间应为 1 至 60000 毫秒");
    setBusy(true);
    try {
      setResult(await desktopRequest<TcpResult>("check_tcp", { host: target, port: Number(targetPort), timeoutMs: Number(timeout) }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tool-panel net-tool tcp-tool" aria-label="TCP 调试">
      <form onSubmit={event => { event.preventDefault(); void check(); }} autoComplete="off">
        <div className="tcp-fields">
          <label>主机
            <input value={host} placeholder="域名或 IP 地址" disabled={busy} spellCheck={false}
              onChange={event => { clear(); setHost(event.currentTarget.value); }}
              onBlur={() => splitEndpoint(host)}
              onPaste={event => {
                if (splitEndpoint(event.clipboardData.getData("text/plain"))) {
                  event.preventDefault();
                  clear();
                }
              }} />
          </label>
          <label>端口
            <input value={port} placeholder="443" inputMode="numeric" disabled={busy}
              onChange={event => { clear(); setPort(event.currentTarget.value); }} />
          </label>
          <label>超时（ms）
            <input value={timeout} inputMode="numeric" disabled={busy}
              onChange={event => { clear(); setTimeoutValue(event.currentTarget.value); }} />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="net-spin" /> : result ? <RotateCcw /> : <Cable />}
            {busy ? "连接中" : result ? "重新检测" : "检测连接"}
          </button>
        </div>
      </form>
      {error && <div className="error-text" role="alert">{error}</div>}
      <div className="tcp-output" role="status">
        {result ? (
          <>
            <div className={result.error ? "net-failed" : "net-success"}>
              {result.error ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
              <strong>{result.error ? "连接失败" : "连接成功"}</strong>
              <span>{elapsed(result.elapsedMs)}</span>
            </div>
            <dl>
              <dt>检测目标</dt><dd>{host.includes(":") ? "[" + hostName(host) + "]" : host.trim()}:{port}</dd>
              <dt>{result.error ? "失败原因" : "对端地址"}</dt><dd>{result.error || result.peer}</dd>
            </dl>
          </>
        ) : (
          <div className="net-empty"><Cable size={23} />
            {busy ? "正在建立 TCP 连接…" : "输入主机和端口，或直接粘贴 host:port"}
          </div>
        )}
      </div>
      <p className="privacy-note">仅检测 TCP 连通性，连接成功后立即断开，不发送业务数据。</p>
    </section>
  );
}
