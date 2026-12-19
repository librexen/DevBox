import { analyzeJson } from "./analysis";

export interface JsonResult {
  ok: true;
  value: unknown;
}

export interface JsonError {
  ok: false;
  error: string;
}

export function parseJson(input: string): JsonResult | JsonError {
  try {
    const value = JSON.parse(input);
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "JSON 解析失败" };
  }
}

export function formatJson(input: string): string {
  return analyzeJson(input, "pretty").text;
}

export function minifyJson(input: string): string {
  const result = analyzeJson(input, "compact");
  if (result.diagnostics.length) throw new SyntaxError(result.diagnostics[0].message);
  return result.text;
}
