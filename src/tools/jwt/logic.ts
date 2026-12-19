import { decodeBase64 } from "../base64/logic";

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  timeClaims: Array<{ name: string; value: number; iso: string }>;
}

function decodeJsonSegment(segment: string): Record<string, unknown> {
  const decoded = decodeBase64(segment);
  const parsed = JSON.parse(decoded);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JWT segment is not a JSON object");
  }
  return parsed as Record<string, unknown>;
}

export function decodeJwt(token: string): DecodedJwt {
  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    throw new Error("JWT 必须包含 header、payload、signature 三段");
  }
  const payload = decodeJsonSegment(parts[1]);
  const timeClaims = ["exp", "iat", "nbf"].flatMap((name) => {
    const value = payload[name];
    if (typeof value !== "number") return [];
    return [{ name, value, iso: new Date(value * 1000).toISOString() }];
  });
  return {
    header: decodeJsonSegment(parts[0]),
    payload,
    signature: parts[2],
    timeClaims
  };
}
