import { invoke, isTauri } from "@tauri-apps/api/core";

export async function copyText(text: string): Promise<void> {
  if (isTauri()) await invoke("plugin:clipboard-manager|write_text", { text });
  else await navigator.clipboard.writeText(text);
}
