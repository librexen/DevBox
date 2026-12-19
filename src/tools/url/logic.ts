export interface QueryRow {
  key: string;
  value: string;
}

export interface ParsedParams {
  baseUrl: string;
  rows: QueryRow[];
  query: string;
}

export function encodeUrlComponent(input: string): string {
  return encodeURIComponent(input);
}

export function decodeUrlComponent(input: string): string {
  return decodeURIComponent(input);
}

export function parseUrlParams(input: string): ParsedParams {
  const trimmed = input.trim();
  let baseUrl = "";
  let query = trimmed;

  if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) {
    const url = new URL(trimmed);
    baseUrl = `${url.origin}${url.pathname}`;
    query = url.search;
  }

  const params = new URLSearchParams(query);
  const rows = Array.from(params.entries()).map(([key, value]) => ({ key, value }));
  return { baseUrl, rows, query: params.toString() };
}
