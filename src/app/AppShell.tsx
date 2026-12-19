import { Home, Settings } from "lucide-react";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { memo, Suspense, useEffect, useState } from "react";
import { version } from "../../package.json";
import { HomeDashboard } from "../home/HomeDashboard";
import { SettingsView, type ThemePreference } from "../settings/SettingsView";
import { formatJson } from "../tools/json/logic";
import { getTool, tools } from "../tools/registry";
import { matchShortcut } from "../tools/selectionMatcher";
import type { ToolManifest } from "../tools/types";

const THEME_KEY = "devbox:theme";
const SELECTION_TOO_LONG = "选中文本超过 64 KiB，已跳过自动识别。";
const SHORTCUT_SELECTION_EVENT = "shortcut-selection";

interface ShortcutSelectionResult {
  ok: boolean;
  text?: string;
  reason?: string;
  restoredClipboard: boolean;
}

interface ToolSession {
  value: unknown;
  revision: number;
}

// Each visited tool owns its editor state and scroll position until the shell unmounts.
const ToolPane = memo(function ToolPane({ tool, session, active }: {
  tool: ToolManifest;
  session: ToolSession;
  active: boolean;
}) {
  const contentClass = tool.id === "json"
    ? "json-content-area"
    : tool.category === "encoding" ? "codec-content-area" : "";
  return (
    <section hidden={!active} className={`content-area ${contentClass}`}>
      <Suspense fallback={<p role="status">正在加载{tool.name}…</p>}>
        <tool.component key={session.revision} initialInput={session.value} active={active} />
      </Suspense>
    </section>
  );
});

export function AppShell() {
  const [activeId, setActiveId] = useState("home");
  const [sessions, setSessions] = useState<Record<string, ToolSession>>({});
  const [themePreference, setThemePreference] = useState<ThemePreference>(readThemePreference);
  const [shortcutNotice, setShortcutNotice] = useState<string>();
  const [themeSaveFailed, setThemeSaveFailed] = useState(false);

  function changeTheme(next: ThemePreference) {
    setThemePreference(next);
    try {
      localStorage.setItem(THEME_KEY, next);
      setThemeSaveFailed(false);
    } catch {
      setThemeSaveFailed(true);
    }
  }

  useEffect(() => {
    if (themePreference === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.dataset.theme = themePreference;
    }
  }, [themePreference]);

  useEffect(() => {
    if (!isTauri()) return;

    let disposed = false;
    const unlisten: (() => void)[] = [];
    function track(stop: () => void) {
      if (disposed) stop();
      else unlisten.push(stop);
    }

    void listen("open-settings", () => {
      if (!disposed) openTool("settings");
    }).then(track).catch(() => setShortcutNotice("菜单栏设置入口初始化失败。"));

    void listen<ShortcutSelectionResult>(SHORTCUT_SELECTION_EVENT, ({ payload }) => {
      if (disposed) return;
      const { match, tooLong } = matchShortcut(payload.ok ? payload.text ?? "" : "");
      if (match) {
        openTool(match.toolId, match.toolId === "json" ? formatJson(String(match.input)) : match.input);
      } else {
        openTool("home");
      }
      setShortcutNotice(getShortcutNotice(payload) ?? (tooLong ? SELECTION_TOO_LONG : undefined));
    })
      .then(track)
      .catch(() => {
        setShortcutNotice("快捷键监听初始化失败，请重新启动 DevBox。");
      });

    return () => {
      disposed = true;
      unlisten.forEach(stop => stop());
    };
  }, []);

  function openTool(toolId: string, input?: unknown) {
    setShortcutNotice(undefined);
    if (getTool(toolId)) {
      setSessions(current => {
        // Only an explicit shortcut import replaces an existing editor.
        if (input === undefined && current[toolId]) return current;
        return {
          ...current,
          [toolId]: { value: input, revision: (current[toolId]?.revision ?? 0) + 1 }
        };
      });
    }
    setActiveId(toolId);
  }

  return (
    <div className="app-shell" onDragOver={preventFileNavigation} onDrop={preventFileNavigation}>
      <aside className="sidebar">
        <div className="brand">
          <strong>DevBox</strong>
          <span className="version">v{version}</span>
        </div>
        <nav className="nav-stack sidebar-home" aria-label="主页">
          <button
            aria-label="首页"
            className={`nav-item ${activeId === "home" ? "active" : ""}`}
            onClick={() => openTool("home")}
          >
            <Home size={18} />
            <span>首页</span>
          </button>
        </nav>
        <nav className="tab-scroll" aria-label="工具标签">
          <div className="sidebar-divider" aria-hidden="true" />
          {tools.map((tool) => {
            const ToolIcon = tool.icon;
            return (
              <button
                key={tool.id}
                aria-label={`切换 ${tool.name}`}
                className={`nav-item ${activeId === tool.id ? "active" : ""}`}
                onClick={() => openTool(tool.id)}
              >
                <ToolIcon size={18} />
                <span>{tool.name}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <button
            aria-label="设置"
            className={`nav-item ${activeId === "settings" ? "active" : ""}`}
            onClick={() => openTool("settings")}
          >
            <Settings size={18} />
            <span>设置</span>
          </button>
        </div>
      </aside>
      {activeId === "home" && (
        <section className="content-area">
          <HomeDashboard tools={tools} onOpenTool={openTool} />
        </section>
      )}
      {activeId === "settings" && (
        <section className="content-area">
          <SettingsView themePreference={themePreference} onThemePreferenceChange={changeTheme} themeSaveFailed={themeSaveFailed} />
        </section>
      )}
      {tools.map(tool => sessions[tool.id] && (
        <ToolPane key={tool.id} tool={tool} session={sessions[tool.id]} active={activeId === tool.id} />
      ))}
      {shortcutNotice ? <div className="shortcut-notice" role="alert">{shortcutNotice}</div> : null}
    </div>
  );
}

// Native file drops are passed to the WebView. Never navigate away from DevBox.
function preventFileNavigation(event: React.DragEvent) {
  if (event.dataTransfer.types?.includes("Files")) event.preventDefault();
}

function getShortcutNotice(result: ShortcutSelectionResult): string | undefined {
  if (!result.restoredClipboard) {
    return "未能恢复原剪贴板内容，请检查剪贴板后重试。";
  }

  if (result.ok) return undefined;

  switch (result.reason) {
    case "permission_denied":
      return "请在系统设置的“隐私与安全性 → 辅助功能”中允许 DevBox，然后重新启动应用。";
    case "copy_failed":
      return "未能复制选中文本，请确认目标应用支持复制后重试。";
    case "clipboard_read_failed":
      return "未能读取选中文本，请检查剪贴板权限后重试。";
    case "selection_too_long":
      return SELECTION_TOO_LONG;
    case "empty_selection":
      return undefined;
    default:
      return "处理选中文本时发生错误，请重试。";
  }
}

function readThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Local storage can be disabled in the WebView.
  }
  return "system";
}
