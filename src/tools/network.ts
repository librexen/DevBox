import { invoke, isTauri } from "@tauri-apps/api/core";

export function desktopRequest<T>(command: string, args: Record<string, unknown>): Promise<T> {
  if (!isTauri()) throw new Error("请在 DevBox 桌面版中发起网络连接");
  return invoke<T>(command, args);
}

export function errorText(error: unknown, fallback = "操作失败，请重试") {
  return error instanceof Error ? error.message : typeof error === "string" ? error : fallback;
}

export function elapsed(ms: number) {
  return ms === 0 ? "< 1 ms" : ms + " ms";
}
