export const maxUuidCount = 100;

function uuidV4(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  // Older WebViews may expose getRandomValues without randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function generateUuids(count: number): string[] {
  if (!Number.isInteger(count) || count < 1 || count > maxUuidCount) {
    throw new Error(`数量必须是 1 到 ${maxUuidCount} 之间的整数`);
  }
  return Array.from({ length: count }, uuidV4);
}
