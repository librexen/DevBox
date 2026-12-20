import { tryConvert } from "../../shared/convert";
import { useCopyFeedback } from "../../shared/clipboard";
import { useState } from "react";
import { ErrorText, OutputBlock } from "../../shared/ui/ToolPanel";
import { generateUuids, maxUuidCount } from "./logic";

function generateBatch(count: string) {
  const { value: uuids = [], error } = tryConvert(() => generateUuids(Number(count)), "UUID 生成失败");
  return { count, uuids, error };
}

export default function UuidTool() {
  const [batch, setBatch] = useState(() => generateBatch("1"));
  const [hyphens, setHyphens] = useState(true);
  const [uppercase, setUppercase] = useState(false);

  const lines = batch.uuids.join("\n");
  const formatted = hyphens ? lines : lines.replaceAll("-", "");
  const output = uppercase ? formatted.toUpperCase() : formatted;

  const { copy, copiedKey, failed } = useCopyFeedback(output);

  return (
    <section className="tool-panel generator-panel uuid-panel" aria-label="UUID 生成">
      <div className="inline-fields">
        <label>
          数量
          <input
            type="number"
            min={1}
            max={maxUuidCount}
            value={batch.count}
            onChange={(event) => setBatch(generateBatch(event.currentTarget.value))}
          />
        </label>
        <button className="primary" onClick={() => setBatch(generateBatch(batch.count))}>重新生成</button>
        <button disabled={!output} onClick={() => copy(output)}>
          {copiedKey ? "已复制" : "复制全部"}
        </button>
      </div>

      <fieldset className="generator-options">
        <legend>UUID v4 格式</legend>
        <label>
          <input type="checkbox" checked={hyphens} onChange={(event) => setHyphens(event.currentTarget.checked)} />
          保留连字符
          <span aria-hidden="true">8-4-4-4-12</span>
        </label>
        <label>
          <input type="checkbox" checked={uppercase} onChange={(event) => setUppercase(event.currentTarget.checked)} />
          大写字母
          <span aria-hidden="true">A–F</span>
        </label>
      </fieldset>

      <ErrorText error={batch.error || (failed ? "复制失败，请手动复制下方的 UUID" : "")} />
      {output && <OutputBlock value={output} />}
    </section>
  );
}
