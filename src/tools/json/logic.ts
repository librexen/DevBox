import { analyzeJson } from "./analysis";

export function isValidJson(input: string): boolean {
  try {
    JSON.parse(input);
    return true;
  } catch {
    return false;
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
