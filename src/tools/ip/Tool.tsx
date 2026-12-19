import { invoke, isTauri } from "@tauri-apps/api/core";
import { AlertCircle, CheckCircle2, LoaderCircle } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import type { ToolViewProps } from "../types";
import { parseAddress, providerIds, type Details, type Provider } from "./logic";
import providers from "./providers.json";
import { lookup } from "./request";

type Result = { details: Details } | { error: string };
type Query = {
  target: string | null;
  sources: Provider[];
  active: Provider;
  results: Partial<Record<Provider, Result>>;
};

export default function IpTool({ initialInput }: ToolViewProps) {
  const [input, setInput] = useState(typeof initialInput === "string" ? initialInput : "");
  const [selected, setSelected] = useState<Provider[]>(["ipwhois"]);
  const [message, setMessage] = useState<{ text: string; local?: boolean }>();
  const [query, setQuery] = useState<Query>();
  const [linkError, setLinkError] = useState(false);
  const revision = useRef(0);
  const busy = query?.sources.some(id => !query.results[id]);

  function reset() {
    revision.current++;
    setMessage(undefined);
    setLinkError(false);
    setQuery(undefined);
  }

  async function run(id: Provider, target: string | null, version: number) {
    let result: Result;
    try {
      result = { details: await lookup(id, target) };
    } catch (error) {
      result = { error: error instanceof Error ? error.message : typeof error === "string" ? error : "查询失败，请稍后重试" };
    }
    if (revision.current !== version) return;
    setQuery(current => current && { ...current, results: { ...current.results, [id]: result } });
  }

  function search(self: boolean) {
    reset();
    let target: string | null = null;
    if (!self) {
      const address = parseAddress(input);
      if (!address) {
        setMessage({ text: "请输入有效的 IPv4 或 IPv6 地址" });
        return;
      }
      if (address.local) {
        setMessage({ text: `${address.ip} 属于${address.local}，无需联网查询。`, local: true });
        return;
      }
      target = address.ip;
    }
    const sources = providerIds.filter(id => selected.includes(id));
    if (!sources.length) {
      setMessage({ text: "请至少勾选一家查询服务" });
      return;
    }
    setQuery({ target, sources, active: sources[0], results: {} });
    for (const id of sources) void run(id, target, revision.current);
  }

  function retry() {
    if (!query) return;
    const { active, target, results } = query;
    setQuery({ ...query, results: { ...results, [active]: undefined } });
    void run(active, target, revision.current);
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    if (!query) return;
    const { sources, active } = query;
    const index = sources.indexOf(active);
    const next = {
      ArrowRight: (index + 1) % sources.length,
      ArrowLeft: (index + sources.length - 1) % sources.length,
      Home: 0,
      End: sources.length - 1
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setQuery({ ...query, active: sources[next] });
    document.getElementById(`ip-tab-${sources[next]}`)?.focus();
  }

  const result = query?.results[query.active];

  return (
    <section className="tool-panel generator-panel ip-panel" aria-label="IP 地址查询">
      <form className="inline-fields" onSubmit={event => { event.preventDefault(); search(false); }}>
        <label>
          IP 地址
          <input
            placeholder="输入 IPv4 或 IPv6 地址"
            value={input}
            autoComplete="off"
            spellCheck={false}
            onChange={event => { setInput(event.target.value); reset(); }}
          />
        </label>
        <button type="submit" className="primary" disabled={busy}>查询</button>
        <button type="button" onClick={() => search(true)} disabled={busy}>查询我的公网 IP</button>
      </form>

      <fieldset className="generator-options">
        <legend>查询服务（可多选）</legend>
        {providerIds.map(id => (
          <div className="ip-provider" key={id}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(id)}
                onChange={() => {
                  setSelected(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
                  reset();
                }}
              />
              {providers[id].name}
            </label>
            <a href={providers[id].website} target="_blank" rel="noopener noreferrer"
              aria-label={providers[id].name + " 官网"}
              onClick={event => {
                if (!isTauri()) return;
                event.preventDefault();
                setLinkError(false);
                void invoke("open_ip_provider", { provider: id }).catch(() => setLinkError(true));
              }}>
              {new URL(providers[id].website).hostname}
            </a>
          </div>
        ))}
      </fieldset>
      {linkError && <div role="alert" className="error-text">无法打开浏览器，请复制上方链接到浏览器中访问。</div>}

      {message && <div role="status" className={message.local ? "ip-local" : "error-text"}>{message.text}</div>}
      {query && (
        <div className="ip-results">
          <div role="tablist" aria-label="查询结果">
            {query.sources.map(id => {
              const item = query.results[id];
              const Icon = !item ? LoaderCircle : "error" in item ? AlertCircle : CheckCircle2;
              return (
                <button
                  key={id}
                  role="tab"
                  id={`ip-tab-${id}`}
                  aria-selected={query.active === id}
                  aria-controls={`ip-result-${id}`}
                  tabIndex={query.active === id ? 0 : -1}
                  onClick={() => setQuery({ ...query, active: id })}
                  onKeyDown={moveTab}
                >
                  {providers[id].name}
                  <Icon
                    size={13}
                    aria-hidden="true"
                    className={!item ? "ip-loading" : "error" in item ? "ip-failed" : "ip-done"}
                  />
                </button>
              );
            })}
          </div>
          {query.sources.map(id => (
            <div key={id} role="tabpanel" hidden={id !== query.active} id={`ip-result-${id}`}
              aria-labelledby={`ip-tab-${id}`} aria-live="polite" tabIndex={0}>
              {id === query.active && (
                !result ? <p className="ip-status">正在查询{query.target ?? "我的公网 IP"}…</p>
                : "error" in result ? (
                  <div className="ip-status ip-failed" role="alert">
                    {result.error}
                    <button onClick={retry}>重试</button>
                  </div>
                ) : (
                  <dl>
                    {result.details.map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
