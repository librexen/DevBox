import he from "he";

export function encodeHtmlEntities(input: string): string {
  return he.encode(input, { useNamedReferences: true });
}

export function decodeHtmlEntities(input: string): string {
  return he.decode(input);
}
