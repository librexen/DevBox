export type TimeUnit = "seconds" | "milliseconds";
export type TimestampUnit = TimeUnit | "unknown";
export type TimeZone = "local" | "utc";

export interface TimestampParse {
  unit: TimestampUnit;
  date: Date;
  seconds: number;
  milliseconds: number;
  local: string;
  utc: string;
  iso: string;
}

export function detectTimestampUnit(input: string): TimestampUnit {
  const text = input.trim();
  if (!/^-?\d+$/.test(text)) return "unknown";
  return /^-?\d{1,10}$/.test(text) ? "seconds" : "milliseconds";
}

export function parseTimestampInput(input: string, unit?: TimeUnit): TimestampParse {
  const trimmed = input.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
      throw new Error("不是合法时间戳或日期时间");
    }
    return buildTimestamp(date, "unknown");
  }

  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) {
    throw new Error("时间戳超出安全整数范围");
  }

  const resolved = unit ?? detectTimestampUnit(trimmed);
  return buildTimestamp(new Date(resolved === "seconds" ? value * 1000 : value), resolved);
}

export function buildTimestamp(date: Date, unit: TimestampUnit): TimestampParse {
  const milliseconds = date.getTime();
  if (Number.isNaN(milliseconds)) {
    throw new Error("不是合法日期时间");
  }
  return {
    unit,
    date,
    seconds: Math.floor(milliseconds / 1000),
    milliseconds,
    local: date.toLocaleString(),
    utc: date.toUTCString(),
    iso: date.toISOString()
  };
}

export const timeParts = [
  { key: "year", label: "年", digits: 4, min: 0, max: 9999 },
  { key: "month", label: "月", digits: 2, min: 1, max: 12 },
  { key: "day", label: "日", digits: 2, min: 1, max: 31 },
  { key: "hour", label: "时", digits: 2, min: 0, max: 23 },
  { key: "minute", label: "分", digits: 2, min: 0, max: 59 },
  { key: "second", label: "秒", digits: 2, min: 0, max: 59 },
  { key: "millisecond", label: "毫秒", digits: 3, min: 0, max: 999 }
] as const;

export type TimeFields = Record<typeof timeParts[number]["key"], string>;

export function timeFields(date: Date | null, zone: TimeZone): TimeFields {
  const fields: TimeFields = {
    year: "", month: "", day: "", hour: "", minute: "", second: "", millisecond: ""
  };
  if (!date) return fields;

  const utc = zone === "utc";
  const values = {
    year: utc ? date.getUTCFullYear() : date.getFullYear(),
    month: (utc ? date.getUTCMonth() : date.getMonth()) + 1,
    day: utc ? date.getUTCDate() : date.getDate(),
    hour: utc ? date.getUTCHours() : date.getHours(),
    minute: utc ? date.getUTCMinutes() : date.getMinutes(),
    second: utc ? date.getUTCSeconds() : date.getSeconds(),
    millisecond: utc ? date.getUTCMilliseconds() : date.getMilliseconds()
  };
  for (const { key, digits } of timeParts) {
    fields[key] = String(values[key]).padStart(digits, "0");
  }
  return fields;
}

export function parseTimeFields(fields: TimeFields, zone: TimeZone): Date | null {
  if (timeParts.some(({ key }) => fields[key] === "")) return null;
  for (const { key, label, min, max } of timeParts) {
    const value = Number(fields[key]);
    if (!/^\d+$/.test(fields[key]) || value < min || value > max) {
      throw new Error(label + "的取值范围为 " + min + "–" + max);
    }
  }

  // setFullYear preserves years 0–99. Reject dates that JavaScript rolls
  // forward, including local times skipped by daylight saving transitions.
  const date = new Date(0);
  const day = [Number(fields.year), Number(fields.month) - 1, Number(fields.day)] as const;
  const time = [Number(fields.hour), Number(fields.minute), Number(fields.second), Number(fields.millisecond)] as const;
  if (zone === "utc") {
    date.setUTCFullYear(...day);
    date.setUTCHours(...time);
  } else {
    date.setFullYear(...day);
    date.setHours(...time);
  }
  const actual = timeFields(date, zone);
  if (timeParts.some(({ key }) => Number(actual[key]) !== Number(fields[key]))) {
    throw new Error("该日期或时间不存在，请检查输入。");
  }
  return date;
}
