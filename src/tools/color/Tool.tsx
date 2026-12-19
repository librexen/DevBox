import { copyText } from "../../shared/clipboard";
import { Check, Copy, History, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ToolViewProps } from "../types";
import { convertColor, parseColor, rgbToHex } from "./logic";
import { colorSchemes, fromPicker, historyKey, historyLimit, readHistory, toPicker, type PickerColor } from "./palette";
import "./color.css";

function CopyButton({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => setStatus(""), [value]);
  useEffect(() => {
    if (!status) return;
    const id = setTimeout(() => setStatus(""), 1400);
    return () => clearTimeout(id);
  }, [status]);

  async function copy() {
    try {
      await copyText(value);
      setStatus("已复制");
    } catch {
      setStatus("复制失败");
    }
  }

  const Icon = !status ? Copy : status === "已复制" ? Check : X;
  return (
    <button className="color-copy" aria-label={status || "复制" + label} title={status || "复制" + label}
      onClick={copy}><Icon size={13} /></button>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

function Picker({ color, onPick }: {
  color: PickerColor;
  onPick: (color: PickerColor, commit: boolean) => void;
}) {
  function point(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    onPick({
      ...color,
      saturation: clamp((event.clientX - left) / width),
      brightness: 1 - clamp((event.clientY - top) / height)
    }, commit);
  }
  const solid = rgbToHex(fromPicker({ ...color, alpha: 1 }));
  function finishRange(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key.startsWith("Arrow") || ["Home", "End", "PageUp", "PageDown"].includes(event.key)) {
      onPick(color, true);
    }
  }
  return (
    <div className="color-picker">
      <div className="color-plane" role="group" tabIndex={0}
        aria-label="调色盘，左右调整饱和度，上下调整明度"
        style={{ backgroundColor: `hsl(${color.hue}, 100%, 50%)` }}
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          point(event, false);
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event, false);
        }}
        onPointerUp={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event, true);
        }}
        onKeyDown={event => {
          const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
          const dy = Number(event.key === "ArrowUp") - Number(event.key === "ArrowDown");
          if (!dx && !dy) return;
          event.preventDefault();
          const step = event.shiftKey ? 0.1 : 0.01;
          onPick({ ...color, saturation: clamp(color.saturation + dx * step), brightness: clamp(color.brightness + dy * step) }, false);
        }}
        onKeyUp={event => { if (event.key.startsWith("Arrow")) onPick(color, true); }}
      >
        <span style={{ left: color.saturation * 100 + "%", top: (1 - color.brightness) * 100 + "%", background: solid }} />
      </div>
      <input type="range" className="color-hue" aria-label="色相" min={0} max={360} value={Math.round(color.hue)}
        onChange={event => onPick({ ...color, hue: event.currentTarget.valueAsNumber }, false)}
        onPointerUp={() => onPick(color, true)} onKeyUp={finishRange} />
      <div className="color-checker">
        <input type="range" aria-label="透明度" min={0} max={100} value={Math.round(color.alpha * 100)}
          style={{ background: `linear-gradient(to right, ${solid}00, ${solid})` }}
          onChange={event => onPick({ ...color, alpha: event.currentTarget.valueAsNumber / 100 }, false)}
          onPointerUp={() => onPick(color, true)} onKeyUp={finishRange} />
      </div>
    </div>
  );
}

function readInput(input: string) {
  try {
    return { rgb: parseColor(input), error: "" };
  } catch (error) {
    return { rgb: null, error: error instanceof Error ? error.message : "颜色转换失败" };
  }
}

export default function ColorTool({ initialInput }: ToolViewProps) {
  const [history, setHistory] = useState(readHistory);
  const [input, setInput] = useState(String(initialInput ?? history[0] ?? "#336699"));
  const edited = useRef(false);
  const { rgb: parsed, error } = readInput(input);
  const [picker, setPicker] = useState(() => toPicker(parsed ?? parseColor("#336699")));
  const { hex, rgb, hsl, alphaPercent } = convertColor(parsed ?? fromPicker(picker));
  const alpha = rgb.a < 1 ? ", " + Number(rgb.a.toFixed(3)) : "";
  const formats = [
    ["HEX", hex],
    ["RGB", `rgb${alpha ? "a" : ""}(${rgb.r}, ${rgb.g}, ${rgb.b}${alpha})`],
    ["HSL", `hsl${alpha ? "a" : ""}(${hsl.h}, ${hsl.s}%, ${hsl.l}%${alpha})`],
    ["Alpha", alphaPercent]
  ];

  function saveHistory(next: string[]) {
    setHistory(next);
    try {
      if (next.length) localStorage.setItem(historyKey, JSON.stringify(next));
      else localStorage.removeItem(historyKey);
    } catch {
      // The picker still works in memory when local storage is unavailable.
    }
  }

  function remember(value: string) {
    if (history[0] === value) return;
    saveHistory([value, ...history.filter(item => item !== value)].slice(0, historyLimit));
  }

  function pick(next: PickerColor, commit: boolean) {
    edited.current = false;
    const value = rgbToHex(fromPicker(next));
    setPicker(next);
    setInput(value);
    if (commit) remember(value);
  }

  function select(value: string) {
    pick(toPicker(parseColor(value), picker.hue), true);
  }

  return (
    <section className="tool-panel color-tool" aria-label="颜色转换">
      <div className="color-editor">
        <Picker color={picker} onPick={pick} />
        <div className="color-values">
          <div className="color-entry">
            <span className="color-checker"><span style={{ background: hex }} /></span>
            <input aria-label="颜色值" value={input} aria-invalid={!!error} spellCheck={false}
              placeholder="HEX、RGB 或 HSL"
              onChange={event => {
                edited.current = true;
                const value = event.currentTarget.value;
                setInput(value);
                const { rgb } = readInput(value);
                if (rgb) setPicker(toPicker(rgb, picker.hue));
              }}
              onBlur={event => {
                if (edited.current && parsed && !event.relatedTarget?.closest(".color-history")) remember(hex);
                edited.current = false;
              }}
              onKeyDown={event => { if (event.key === "Enter" && parsed) remember(hex); }} />
          </div>
          {error && <div role="alert">{error}</div>}
          {formats.map(([label, value]) => (
            <div className="color-format" key={label}>
              <span>{label}</span><code>{error ? "—" : value}</code>
              {!error && <CopyButton label={label} value={value} />}
            </div>
          ))}
        </div>
      </div>

      <section className="color-history" aria-label="取色历史">
        <div className="color-heading">
          <h2><History size={14} />取色历史</h2>
          {history.length > 0 && <button onClick={() => saveHistory([])}><Trash2 size={12} />清空</button>}
        </div>
        <div className="color-recent">
          {!history.length && <span>取色后会在本机保留最近 {historyLimit} 种颜色</span>}
          {history.map(value => (
            <button key={value} className="color-checker" title={value} aria-label={"使用历史颜色 " + value}
              aria-pressed={!error && hex === value}
              onClick={() => select(value)}><span style={{ background: value }} /></button>
          ))}
        </div>
      </section>

      <section aria-label="配色方案">
        <div className="color-heading"><h2>配色方案</h2><span>点击色块应用{rgb.a < 1 ? " · 配色使用不透明色" : ""}</span></div>
        <div className="color-schemes">
          {colorSchemes(rgb).map(({ name, colors }) => (
            <section key={name} aria-label={name}>
              <div className="color-heading">
                <h3>{name}</h3><CopyButton label={name} value={colors.join(", ")} />
              </div>
              <div className="color-strip">
                {colors.map(value => (
                  <button key={value} aria-label={"应用 " + value} title={"应用 " + value} onClick={() => select(value)}>
                    <span style={{ background: value }} /><code>{value}</code>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>
    </section>
  );
}
