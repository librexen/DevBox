export interface RandomOptions {
  length: number;
  count: number;
  useLower?: boolean;
  useUpper?: boolean;
  useDigits?: boolean;
  useSymbols?: boolean;
  customChars?: string;
}

const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*_-+="
};

export function generateRandomStrings(options: RandomOptions): string[] {
  const presets =
    `${options.useLower ? SETS.lower : ""}${options.useUpper ? SETS.upper : ""}` +
    `${options.useDigits ? SETS.digits : ""}${options.useSymbols ? SETS.symbols : ""}`;
  // Iterate Unicode code points so a surrogate pair is sampled as one character.
  const alphabet = Array.from(new Set(presets + (options.customChars ?? "")));
  if (!alphabet.length) throw new Error("请至少选择一种字符集或输入自定义字符");
  const { length, count } = options;
  if (!Number.isInteger(length) || length < 1 || length > 512) throw new Error("长度必须是 1 到 512 之间的整数");
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error("数量必须是 1 到 100 之间的整数");
  return Array.from({ length: count }, () => randomString(length, alphabet));
}

function randomString(length: number, alphabet: string[]): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join("");
}
