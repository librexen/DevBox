export function encodeUnicodeEscapes(input: string): string {
  let output = "";
  for (let index = 0; index < input.length; index += 1) {
    output += `\\u${input.charCodeAt(index).toString(16).padStart(4, "0")}`;
  }
  return output;
}

export function decodeUnicodeEscapes(input: string): string {
  return input.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  );
}
