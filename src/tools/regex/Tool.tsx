import { useEffect, useState } from "react";
import { ErrorText, ToolPanel } from "../../shared/ui/ToolPanel";
import type { Conversion } from "../../shared/convert";
import type { RegexResult } from "./logic";

type RegexResponse = Conversion<RegexResult>;

export default function RegexTool() {
  const [pattern, setPattern] = useState("\\w+");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("DevBox 123");
  const [result, setResult] = useState<RegexResponse>();

  useEffect(() => {
    if (text.length + pattern.length + flags.length > 1024 * 1024) {
      setResult({ error: "输入过长，请缩短表达式或测试文本后重试。" });
      return;
    }
    setResult(undefined);
    // A single RegExp.exec can block indefinitely. Terminate the worker on edits or timeout.
    let worker: Worker | undefined;
    let timeout: number;
    function stop() {
      window.clearTimeout(timeout);
      worker?.terminate();
      worker = undefined;
    }
    function finish(response: RegexResponse) {
      if (!worker) return;
      stop();
      setResult(response);
    }
    const pending = window.setTimeout(() => {
      try {
        worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = event => finish(event.data);
        worker.onerror = () => finish({ error: "正则执行失败，请重试。" });
        timeout = window.setTimeout(() => finish({ error: "正则执行超过 1 秒，已停止。请简化表达式或缩短文本。" }), 1000);
        worker.postMessage({ pattern, flags, text });
      } catch {
        stop();
        setResult({ error: "无法启动正则测试，请重新打开工具。" });
      }
    }, 120);
    return () => {
      window.clearTimeout(pending);
      stop();
    };
  }, [pattern, flags, text]);

  return (
    <ToolPanel title="正则测试" description="测试 pattern、flags、匹配结果和捕获组。">
      <input aria-label="正则表达式" value={pattern} onChange={(event) => setPattern(event.target.value)} placeholder="pattern" />
      <input aria-label="标志" value={flags} onChange={(event) => setFlags(event.target.value)} placeholder="flags" />
      <textarea aria-label="测试文本" value={text} onChange={(event) => setText(event.target.value)} placeholder="测试文本" />
      <ErrorText error={result?.error} />
      {result?.value && <>
        <div role="status">{result.value.truncated
          ? "结果过多，仅显示前 " + result.value.matches.length + " 项"
          : "共匹配 " + result.value.matches.length + " 项"}</div>
        <div className="match-list">{result.value.matches.map(match => (
          <div key={match.index}>{match.index}: {match.text} {match.groups.length ? "(" + match.groups.join(", ") + ")" : ""}</div>
        ))}</div>
      </>}
    </ToolPanel>
  );
}
