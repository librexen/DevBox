import { Monitor } from "lucide-react";
import { version } from "../../package.json";
import { GlobalShortcut } from "./GlobalShortcut";
import "./settings.css";

export type ThemePreference = "system" | "light" | "dark";

interface SettingsViewProps {
  themePreference: ThemePreference;
  themeSaveFailed: boolean;
  onThemePreferenceChange: (preference: ThemePreference) => void;
}

export function SettingsView({ themePreference, onThemePreferenceChange, themeSaveFailed }: SettingsViewProps) {
  return (
    <section className="tool-panel settings-panel" aria-label="设置">
      <h1>设置</h1>
      <GlobalShortcut />
      <div className="settings-group">
        <div className="settings-row">
          <Monitor size={18} />
          <div className="settings-label">
            <label htmlFor="theme-preference">主题</label>
            <p>设置 DevBox 的显示外观</p>
          </div>
          <select id="theme-preference" value={themePreference}
            onChange={event => onThemePreferenceChange(event.currentTarget.value as ThemePreference)}>
            <option value="system">跟随系统</option>
            <option value="light">浅色模式</option>
            <option value="dark">深色模式</option>
          </select>
        </div>
      </div>
      {themeSaveFailed && <div className="error-text" role="alert">无法保存主题，本次运行期间仍然有效。</div>}
      <p className="privacy-note">快捷键和主题设置仅保存在本机。</p>
      <span className="settings-version">DevBox v{version}</span>
    </section>
  );
}
