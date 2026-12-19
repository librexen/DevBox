import ipaddr from "ipaddr.js";

export interface TcpResult {
  elapsedMs: number;
  peer: string | null;
  error: string | null;
}

export function hostName(input: string) {
  const host = input.trim();
  if (!host || host.length > 253 || host.includes("%")) return "";
  if (host.startsWith("[") && host.endsWith("]")) {
    const literal = host.slice(1, -1);
    return ipaddr.IPv6.isValid(literal) ? literal : "";
  }
  if (ipaddr.IPv6.isValid(host) || ipaddr.IPv4.isValidFourPartDecimal(host)) return host;
  if (/^[\d.]+$/.test(host) ||
    !host.replace(/\.$/, "").split(".").every(part => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(part))) return "";
  return host;
}

export function endpoint(text: string) {
  const match = /^(?:tcp:\/\/)?(\[[^\]]+\]|[^:\s/]+):(\d{1,5})$/i.exec(text.trim());
  if (!match || !Number(match[2]) || Number(match[2]) > 65535) return null;
  const host = hostName(match[1]);
  return host ? { host, port: match[2] } : null;
}
