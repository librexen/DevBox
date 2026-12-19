import { hslToRgb, rgbToHex, rgbToHsl, type RgbColor } from "./logic";

// Keep the picker coordinates independent of 8-bit rounding, especially at black.
export interface PickerColor {
  hue: number;
  saturation: number;
  brightness: number;
  alpha: number;
}

export function toPicker(rgb: RgbColor, fallbackHue = 0): PickerColor {
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const min = Math.min(rgb.r, rgb.g, rgb.b);
  return {
    hue: max === min ? fallbackHue : rgbToHsl(rgb).h,
    saturation: max ? (max - min) / max : 0,
    brightness: max / 255,
    alpha: rgb.a
  };
}

export function fromPicker({ hue, saturation, brightness, alpha }: PickerColor): RgbColor {
  const lightness = brightness * (1 - saturation / 2);
  const span = Math.min(lightness, 1 - lightness);
  return hslToRgb({
    h: hue,
    s: span ? (brightness - lightness) / span * 100 : 0,
    l: lightness * 100,
    a: alpha
  });
}

export function colorSchemes(rgb: RgbColor) {
  const { h, s, l } = rgbToHsl(rgb);
  const base = rgbToHex({ ...rgb, a: 1 });
  const tone = (offset: number, lightness: number, saturation = s) =>
    rgbToHex(hslToRgb({ h: h + offset, s: saturation, l: lightness, a: 1 }));

  // Keep accents visible even for nearly black, white or achromatic bases.
  const mid = Math.max(38, Math.min(60, l));
  const accent = (offset: number, lightness = mid) =>
    tone(offset, lightness, Math.max(45, s));
  const shades = [12, 30, 50, 70, 90];
  const nearest = shades.reduce((a, b) => Math.abs(a - l) < Math.abs(b - l) ? a : b);
  return [
    { name: "单色渐变", colors: shades.map(value => value === nearest ? base : tone(0, value)) },
    { name: "邻近色", colors: [accent(-60), accent(-30), base, accent(30), accent(60)] },
    { name: "互补色", colors: [tone(0, l > 65 ? 24 : 86), base, accent(180, 82), accent(180), accent(180, 22)] },
    { name: "分裂互补色", colors: [accent(150), accent(150, 78), base, accent(210, 78), accent(210)] },
    { name: "三角色", colors: [accent(120), accent(120, 84), base, accent(240, 84), accent(240)] },
    { name: "正方形配色", colors: [base, accent(90), accent(180), accent(270), tone(0, l > 65 ? 26 : 88)] }
  ];
}

export const historyLimit = 16;
export const historyKey = "devbox:color-history";

export function readHistory(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return [...new Set(stored.filter((item): item is string =>
      typeof item === "string" && /^#[\da-f]{6}([\da-f]{2})?$/.test(item)
    ))].slice(0, historyLimit);
  } catch {
    return [];
  }
}
