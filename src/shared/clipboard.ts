import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

// Tables can share one feedback state across many copy buttons.
export function useCopyFeedback(resetKey: string, duration?: number) {
  const [copiedKey, setCopiedKey] = useState<string | null>();

  useEffect(() => setCopiedKey(undefined), [resetKey]);
  useEffect(() => {
    if (copiedKey === undefined || !duration) return;
    const timer = setTimeout(() => setCopiedKey(undefined), duration);
    return () => clearTimeout(timer);
  }, [copiedKey, duration]);

  async function copy(text: string, key = "all") {
    try {
      if (isTauri()) await invoke("plugin:clipboard-manager|write_text", { text });
      else await navigator.clipboard.writeText(text);
      setCopiedKey(key);
    } catch {
      setCopiedKey(null);
    }
  }

  const failed = copiedKey === null;
  const label = failed ? "复制失败" : copiedKey ? "已复制" : "";
  return { copy, copiedKey, failed, label };
}
