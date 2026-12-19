import { Fragment, useMemo, useState } from "react";
import { ErrorText, ToolPanel } from "../../shared/ui/ToolPanel";
import type { ToolViewProps } from "../types";
import { hashText } from "./logic";

export default function HashTool({ initialInput }: ToolViewProps) {
  const [input, setInput] = useState(String(initialInput ?? ""));
  const hashes = useMemo(() => {
    try {
      return hashText(input);
    } catch {
      return null;
    }
  }, [input]);
  return (
    <ToolPanel title="哈希计算" description="计算文本 MD5、SHA-1、SHA-256、SHA-512。">
      <textarea aria-label="待计算文本" value={input} onChange={(event) => setInput(event.target.value)} placeholder="输入文本" />
      {hashes ? <dl className="hash-list">
        {Object.entries(hashes).map(([key, value]) => <Fragment key={key}><dt>{key.toUpperCase()}</dt><dd>{value}</dd></Fragment>)}
      </dl> : <ErrorText error="无法计算哈希，请检查输入文本是否包含不完整的 Unicode 字符。" />}
    </ToolPanel>
  );
}
