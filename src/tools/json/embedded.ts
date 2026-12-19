// Only unwrap complete JSON strings. Form parameters, URLs and text containing
// a JSON fragment must remain verbatim, even if part of the value is decodable.
export function embeddedJson(raw: string): string | undefined {
  if (!/^" *[\[{"\\]/.test(raw)) return;
  try {
    let value: unknown = JSON.parse(raw);
    for (let layer = 0; layer < 5 && typeof value === "string"; layer++) {
      if (!/^[ \t\r\n]*[\[{"]/.test(value)) return;
      const parsed = JSON.parse(value);
      // Keep the source spelling of large numbers and duplicate keys.
      if (parsed !== null && typeof parsed === "object") return value.trim();
      value = parsed;
    }
  } catch {
    return;
  }
}
