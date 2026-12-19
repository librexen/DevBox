import { invoke, isTauri } from "@tauri-apps/api/core";
import { Keyboard, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

interface ShortcutInfo {
  current: string;
  defaultShortcut: string;
  registered: boolean;
  isMac: boolean;
}

// Use the physical key code. Option + D produces “∂” on a US Mac keyboard.
const keyNames: Record<string, string> = {
  Space: "空格", Enter: "Enter", Backspace: "Backspace", Delete: "Delete",
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
  Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
  Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/"
};
const mainKeys = [
  ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", key => "Key" + key),
  ...Array.from("0123456789", key => "Digit" + key),
  ...Object.keys(keyNames),
  ...Array.from({ length: 20 }, (_, i) => "F" + (i + 1))
];
const modifiers = ["control", "alt", "shift", "super"];

function keyLabel(code: string, isMac: boolean) {
  const labels: Record<string, string> = {
    alt: isMac ? "⌥ Option" : "Alt", control: isMac ? "⌃ Control" : "Ctrl",
    super: isMac ? "⌘ Command" : "Super", shift: isMac ? "⇧ Shift" : "Shift"
  };
  return labels[code] ?? keyNames[code] ?? code.replace(/^(Key|Digit)/, "");
}

function ShortcutEditor({ info, onSave, onCancel, saving }: {
  info: ShortcutInfo;
  onSave: (value: string) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState(info.current.split("+"));
  const [hint, setHint] = useState("");
  const key = draft[draft.length - 1];
  const valid = draft.some(part => ["alt", "control", "super"].includes(part));

  useEffect(() => {
    function capture(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!saving) onCancel();
        return;
      }
      if (event.key === "Tab" || ["Meta", "Alt", "Control", "Shift"].includes(event.key)) return;
      const held = [
        event.ctrlKey && "control", event.altKey && "alt", event.shiftKey && "shift", event.metaKey && "super"
      ].filter((part): part is string => !!part);
      if (!held.length && ["Enter", "Space", "ArrowUp", "ArrowDown"].includes(event.code)) return;
      event.preventDefault();
      if (event.repeat || saving) return;
      if (!mainKeys.includes(event.code) || !(event.altKey || event.ctrlKey || event.metaKey)) {
        setHint(info.isMac ? "请搭配 Control、Option 或 Command 使用。" : "请搭配 Ctrl、Alt 或 Super 使用。");
        return;
      }
      setHint("");
      setDraft([...held, event.code]);
    }
    window.addEventListener("keydown", capture, true);
    return () => window.removeEventListener("keydown", capture, true);
  }, [info.isMac, saving, onCancel]);

  useEffect(() => {
    const notify = (recording: boolean) => invoke("set_shortcut_recording", { recording }).catch(() => {});
    void notify(true);
    return () => { void notify(false); };
  }, []);

  return (
    <div className="shortcut-editor">
      <p>直接按下新组合键，或点选下方的修饰键和主键。按 Esc 取消。</p>
      <div className="shortcut-keys">
        {modifiers.map(mod => (
          <button key={mod} disabled={saving} aria-pressed={draft.includes(mod)} onClick={() => {
            setHint("");
            setDraft([...modifiers.filter(m => m === mod ? !draft.includes(m) : draft.includes(m)), key]);
          }}>{keyLabel(mod, info.isMac)}</button>
        ))}
        <span>+</span>
        <select aria-label="主键" value={key} disabled={saving} onChange={event => {
          setHint("");
          setDraft([...draft.slice(0, -1), event.currentTarget.value]);
        }}>
          {mainKeys.map(code => <option key={code} value={code}>{keyLabel(code, info.isMac)}</option>)}
        </select>
      </div>
      <div className="shortcut-actions">
        <span>{hint || (!valid && "至少选择一个 Shift 以外的修饰键。")}</span>
        <button disabled={saving} onClick={onCancel}>取消</button>
        <button className="primary" disabled={saving || !valid} onClick={() => onSave(draft.join("+"))}>
          {saving ? "保存中…" : "保存"}
        </button>
      </div>
    </div>
  );
}

export function GlobalShortcut() {
  const [info, setInfo] = useState<ShortcutInfo>();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isTauri()) return;
    invoke<ShortcutInfo>("get_global_shortcut").then(setInfo).catch(() => setError("读取快捷键失败，请重新打开设置。"));
  }, []);

  async function save(shortcut: string) {
    setSaving(true);
    setError("");
    try {
      const updated = await invoke<ShortcutInfo>("set_global_shortcut", { shortcut });
      setInfo(updated);
      setEditing(false);
    } catch (reason) {
      setError(typeof reason === "string" ? reason : "修改快捷键失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="settings-group" aria-label="全局快捷键">
      <div className="settings-row">
        <Keyboard size={18} />
        <div className="settings-label">
          <strong>全局快捷键</strong>
          <p>唤起 DevBox 并识别选中的文本</p>
        </div>
        {info ? (
          <div className="shortcut-current" aria-label="当前快捷键">
            {info.current.split("+").map(code => <kbd key={code}>{keyLabel(code, info.isMac)}</kbd>)}
          </div>
        ) : !error && <span>{isTauri() ? "读取中…" : "请在桌面版中设置"}</span>}
        {info && !editing && <button disabled={saving} onClick={() => { setEditing(true); setError(""); }}>修改</button>}
      </div>
      {info && editing && <ShortcutEditor info={info} onSave={save} saving={saving}
        onCancel={() => { setEditing(false); setError(""); }} />}
      {error && <div className="error-text" role="alert">{error}</div>}
      {info && !info.registered && <p role="alert">当前快捷键未注册成功，可能已被占用。请修改组合或重新保存。</p>}
      {info && !editing && info.current !== info.defaultShortcut && (
        <button className="shortcut-reset" disabled={saving} onClick={() => save(info.defaultShortcut)}>
          <RotateCcw size={12} />恢复默认 {info.defaultShortcut.split("+").map(code => keyLabel(code, info.isMac)).join(" + ")}
        </button>
      )}
    </section>
  );
}
