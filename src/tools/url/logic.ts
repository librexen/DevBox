export function encodeUrlComponent(input: string): string {
  return encodeURIComponent(input);
}

export function decodeUrlComponent(input: string): string {
  return decodeURIComponent(input);
}

export function hasUrlScheme(input: string) {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(input);
}

export function parseUrlParams(input: string) {
  const trimmed = input.trim();
  const query = hasUrlScheme(trimmed) ? new URL(trimmed).search : trimmed;
  const params = new URLSearchParams(query);
  const rows = Array.from(params, ([key, value]) => ({ key, value }));
  return { rows, query: params.toString() };
}
