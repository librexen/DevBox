import { tryConvert } from "../../shared/convert";
import { useMemo, useState } from "react";
import { ErrorText, OutputBlock, ToolPanel } from "../../shared/ui/ToolPanel";
import type { ToolViewProps } from "../types";
import { parseUrlParams } from "./logic";

export default function UrlParamsTool({ initialInput }: ToolViewProps) {
  const [input, setInput] = useState(String(initialInput ?? ""));
  const { value: parsed, error } = useMemo(
    () => tryConvert(() => parseUrlParams(input), "URL 参数解析失败"), [input]
  );

  return (
    <ToolPanel title="URL 参数解析" description="展开 query 参数，并反向生成 query string。">
      <textarea aria-label="URL 或查询参数" spellCheck={false} value={input} onChange={(event) => setInput(event.target.value)} placeholder="https://example.com?a=1&b=2" />
      <ErrorText error={error} />
      {parsed && (
        <table className="param-table">
          <thead><tr><th>Key</th><th>Value</th></tr></thead>
          <tbody>{parsed.rows.map((row, index) => <tr key={`${row.key}-${index}`}><td>{row.key}</td><td>{row.value}</td></tr>)}</tbody>
        </table>
      )}
      <OutputBlock value={parsed?.query ?? ""} />
    </ToolPanel>
  );
}
