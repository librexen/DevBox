import { Pause, Play } from "lucide-react";
import { useId, useLayoutEffect, useState } from "react";
import type { ToolViewProps } from "../types";
import {
  detectTimestampUnit,
  parseTimeFields,
  parseTimestampInput,
  timeFields,
  timeParts,
  type TimeFields,
  type TimeUnit,
  type TimeZone
} from "./logic";

// Keep an incomplete edit only in its source row. The other rows always
// derive from the same instant, including when changing display units.
type Input = Date | string | { zone: TimeZone; fields: TimeFields };

function convert(input: Input, unit: TimeUnit) {
  try {
    if (input instanceof Date) return { date: input };
    if (typeof input === "string") {
      if (!input.trim()) return { date: null };
      const { date } = parseTimestampInput(input, unit);
      const years = [date.getFullYear(), date.getUTCFullYear()];
      if (years.some(year => year < 0 || year > 9999)) {
        return { date: null, error: "年份超出 0000–9999，请检查时间戳和单位。" };
      }
      return { date };
    }
    return { date: parseTimeFields(input.fields, input.zone) };
  } catch (error) {
    return { date: null, error: error instanceof Error ? error.message : "时间解析失败" };
  }
}

export default function TimestampTool({ initialInput, active = true }: ToolViewProps) {
  const timestampId = useId();
  const [input, setInput] = useState<Input>(() => initialInput == null ? new Date() : String(initialInput));
  const [unit, setUnit] = useState<TimeUnit>(() =>
    detectTimestampUnit(String(initialInput ?? "")) === "seconds" ? "seconds" : "milliseconds"
  );
  const [playing, setPlaying] = useState(false);
  const [timeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);

  // Apply the first whole second before the pause button becomes visible.
  useLayoutEffect(() => {
    if (!active || !playing) return;
    let timer: number;
    function tick() {
      const now = Date.now();
      const second = Math.floor(now / 1000) * 1000;
      setInput(new Date(second));
      // Re-align after a delayed callback or a suspended window.
      timer = window.setTimeout(tick, second + 1000 - now);
    }
    tick();
    return () => window.clearTimeout(timer);
  }, [active, playing]);

  const { date, error } = convert(input, unit);
  const timestamp = typeof input === "string" ? input
    : date ? String(unit === "seconds" ? Math.floor(date.getTime() / 1000) : date.getTime()) : "";

  function edit(next: Input) {
    setPlaying(false);
    setInput(next);
  }

  function changeUnit(next: TimeUnit) {
    if (date && typeof input === "string") setInput(date);
    setUnit(next);
  }

  function timeRow(zone: TimeZone, title: string, zoneLabel: string) {
    const fields = typeof input === "object" && "zone" in input && input.zone === zone
      ? input.fields : timeFields(date, zone);

    function changeField(key: keyof TimeFields, text: string) {
      if (/^\d*$/.test(text)) edit({ zone, fields: { ...fields, [key]: text } });
    }

    return (
      <div role="group" aria-label={title}>
        <div className="timestamp-zone-heading">
          <span>{title}</span>
          <span>{zoneLabel}</span>
        </div>
        <div className="timestamp-fields">
          {timeParts.map(({ key, label, digits }) => (
            <label key={key}>
              <input
                inputMode="numeric"
                maxLength={digits}
                value={fields[key]}
                onFocus={(event) => {
                  setPlaying(false);
                  event.currentTarget.select();
                }}
                onChange={(event) => changeField(key, event.currentTarget.value)}
                onBlur={() => {
                  const text = fields[key];
                  if (text && text.length < digits) changeField(key, text.padStart(digits, "0"));
                }}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="tool-panel timestamp-panel" aria-label="时间戳转换">
      <div className="timestamp-entry">
        <div className="timestamp-value">
          <label htmlFor={timestampId}>时间戳</label>
          <div className="timestamp-input">
            <input
              id={timestampId}
              placeholder="输入时间戳或日期时间"
              value={timestamp}
              spellCheck={false}
              onFocus={() => setPlaying(false)}
              onChange={(event) => edit(event.currentTarget.value)}
              onPaste={(event) => {
                const text = event.clipboardData.getData("text/plain").trim();
                const detected = detectTimestampUnit(text);
                if (detected === "unknown") return;
                event.preventDefault();
                setUnit(detected);
                edit(text);
              }}
            />
            <select
              aria-label="时间戳单位"
              value={unit}
              onChange={(event) => changeUnit(event.currentTarget.value as TimeUnit)}
            >
              <option value="seconds">秒</option>
              <option value="milliseconds">毫秒</option>
            </select>
          </div>
        </div>
        <button type="button" className="primary" onClick={() => setPlaying(!playing)}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? "暂停" : "播放"}
        </button>
      </div>

      {timeRow("local", "本地时间", timeZone)}
      {timeRow("utc", "UTC 时间", "UTC+00:00")}
      {error && <div className="error-text" role="alert">{error}</div>}
    </section>
  );
}
