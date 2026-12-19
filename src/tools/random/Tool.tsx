import { useMemo, useState } from "react";
import { ErrorText, OutputBlock } from "../../shared/ui/ToolPanel";
import { generateRandomStrings } from "./logic";

const groups = [
  { key: "useDigits", label: "数字", example: "0–9" },
  { key: "useUpper", label: "大写英文字母", example: "A–Z" },
  { key: "useLower", label: "小写英文字母", example: "a–z" },
  { key: "useSymbols", label: "符号", example: "!@#" }
] as const;

export default function RandomTool() {
  const [length, setLength] = useState("16");
  const [count, setCount] = useState("5");
  const [selected, setSelected] = useState({
    useDigits: true, useUpper: true, useLower: true, useSymbols: false
  });
  const [customChars, setCustomChars] = useState("");
  const [customOnly, setCustomOnly] = useState(false);
  const [nonce, setNonce] = useState(0);

  const result = useMemo(() => {
    try {
      const options = { length: Number(length), count: Number(count), customChars, ...(customOnly ? {} : selected) };
      return { output: generateRandomStrings(options).join("\n"), error: "" };
    } catch (error) {
      return { output: "", error: error instanceof Error ? error.message : "随机字符串生成失败" };
    }
  }, [length, count, selected, customChars, customOnly, nonce]);

  return (
    <section className="tool-panel generator-panel" aria-label="随机数生成">
      <div className="inline-fields">
        <label>长度<input type="number" min={1} max={512} value={length} onChange={(event) => setLength(event.target.value)} /></label>
        <label>数量<input type="number" min={1} max={100} value={count} onChange={(event) => setCount(event.target.value)} /></label>
        <button className="primary" onClick={() => setNonce((value) => value + 1)}>重新生成</button>
      </div>

      <fieldset className="generator-options" disabled={customOnly}>
        <legend>字符集</legend>
        {groups.map(({ key, label, example }) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={!customOnly && selected[key]}
              onChange={(event) => setSelected({ ...selected, [key]: event.currentTarget.checked })}
            />
            {label}
            <span aria-hidden="true">{example}</span>
          </label>
        ))}
      </fieldset>

      <div className="random-custom">
        <label htmlFor="random-chars">自定义字符集</label>
        <label>
          <input type="checkbox" checked={customOnly} onChange={(event) => setCustomOnly(event.currentTarget.checked)} />
          仅使用自定义
        </label>
        <input
          id="random-chars"
          value={customChars}
          onChange={(event) => setCustomChars(event.currentTarget.value)}
          spellCheck={false}
          placeholder={customOnly ? "输入要使用的字符，例如 ABC123" : "输入字符与勾选项组合，重复字符自动去重"}
        />
      </div>

      <ErrorText error={customOnly && !customChars ? "请输入自定义字符集" : result.error} />
      {!result.error && <OutputBlock value={result.output} />}
    </section>
  );
}
