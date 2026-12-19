export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
  a: number;
}

export interface ConvertedColor {
  hex: string;
  rgb: RgbColor;
  hsl: HslColor;
  alphaPercent: string;
}

export function convertColor(input: string | RgbColor): ConvertedColor {
  const rgb = typeof input === "string" ? parseColor(input) : input;
  const { h, s, l, a } = rgbToHsl(rgb);
  return {
    hex: rgbToHex(rgb),
    rgb,
    hsl: { h: Math.round(h) % 360, s: Math.round(s), l: Math.round(l), a },
    alphaPercent: `${Math.round(rgb.a * 100)}%`
  };
}

export function parseColor(input: string): RgbColor {
  const value = input.trim();
  if (value.startsWith("#")) return parseHex(value);
  const match = value.match(/^(rgb|hsl)a?\(([^)]+)\)$/i);
  if (!match) throw new Error("支持 HEX、RGB(A)、HSL(A) 颜色");
  const parts = match[2].split(",").map(part => part.trim());
  if (parts.length < 3 || parts.length > 4 || parts.some(part => !part)) {
    throw new Error("请输入三个颜色分量和可选的透明度");
  }
  const [x, y, z, alpha = "1"] = parts;
  const a = toAlpha(alpha);
  if (match[1].toLowerCase() === "rgb") return { r: toByte(x), g: toByte(y), b: toByte(z), a };
  const h = Number(x);
  const s = Number(y.replace(/%$/, ""));
  const l = Number(z.replace(/%$/, ""));
  if (!Number.isFinite(h) || ![s, l].every(n => n >= 0 && n <= 100) || y === "%" || z === "%") {
    throw new Error("请输入有效色相，饱和度和亮度应在 0–100% 之间");
  }
  return hslToRgb({ h, s, l, a });
}

function parseHex(input: string): RgbColor {
  const hex = input.replace("#", "");
  const expanded = hex.length === 3 ? hex.split("").map((char) => char + char).join("") : hex;
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(expanded)) {
    throw new Error("不是合法 HEX 颜色");
  }
  return {
    r: Number.parseInt(expanded.slice(0, 2), 16),
    g: Number.parseInt(expanded.slice(2, 4), 16),
    b: Number.parseInt(expanded.slice(4, 6), 16),
    a: expanded.length === 8 ? Number.parseInt(expanded.slice(6, 8), 16) / 255 : 1
  };
}

export function rgbToHex({ r, g, b, a }: RgbColor): string {
  const bytes = [r, g, b];
  if (a < 1) bytes.push(a * 255);
  return `#${bytes.map((value) => toByte(value).toString(16).padStart(2, "0")).join("")}`;
}

export function rgbToHsl({ r, g, b, a }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l: l * 100, a };
  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
  if (max === gn) h = 60 * ((bn - rn) / delta + 2);
  if (max === bn) h = 60 * ((rn - gn) / delta + 4);
  return {
    h: (h + 360) % 360,
    s: s * 100,
    l: l * 100,
    a
  };
}

export function hslToRgb({ h, s, l, a }: HslColor): RgbColor {
  h = ((h % 360) + 360) % 360;
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  const [rn, gn, bn] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
    a
  };
}

function toByte(value: string | number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 255) throw new Error("RGB 值必须在 0-255 之间");
  return Math.round(number);
}

function toAlpha(value: string | number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) throw new Error("Alpha 必须在 0-1 之间");
  return number;
}
