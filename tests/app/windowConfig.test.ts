import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const tauriAppSource = readFileSync("src-tauri/src/lib.rs", "utf8");
const traySetup = tauriAppSource.split("fn setup_tray(")[1].split("\n}")[0];

describe("Tauri window configuration", () => {
  it("lets the WebView receive local image drops in the EXIF tool", () => {
    expect(config.app.windows[0].dragDropEnabled).toBe(false);
  });

  it("opens at the design specification size without a visible native title", () => {
    const [mainWindow] = config.app.windows;

    expect(mainWindow.width).toBe(880);
    expect(mainWindow.height).toBe(600);
    expect(mainWindow.title).toBe("");
  });

  it("hides the main window and its Dock icon together on macOS", () => {
    const closeHandler = tauriAppSource.split("WindowEvent::CloseRequested")[1].split(".build(")[0];
    expect(closeHandler).toContain("api.prevent_close()");
    expect(closeHandler).toContain("window.hide()");
    expect(closeHandler).toContain("set_activation_policy(tauri::ActivationPolicy::Accessory)");
  });

  it("restores the Dock icon before showing the window for every reopen path", () => {
    expect(tauriAppSource).toContain("RunEvent::Reopen");
    const show = tauriAppSource.split("fn show_window(")[1].split("\n}")[0];
    expect(show).toMatch(/set_activation_policy\(tauri::ActivationPolicy::Regular\).*window\.show\(\)/s);
  });

  it("opens the main window directly when the tray icon is left-clicked", () => {
    expect(traySetup).toContain(".show_menu_on_left_click(false)");
    expect(traySetup).toContain("TrayIconEvent::Click");
    expect(traySetup).toContain("MouseButtonState::Up");
    expect(traySetup).toMatch(/MouseButton::Left => \{[^}]*show_window\(app\)/);
  });

  it("keeps the native macOS tray icon free of an automatic menu", () => {
    const macBuilder = traySetup.split('#[cfg(not(target_os = "macos"))]')[0];
    expect(macBuilder).toContain(".icon_as_template(true)");
    expect(macBuilder + traySetup.split("let tray = tray")[1]).not.toContain(".menu(");
    expect(traySetup).toMatch(/MouseButton::Right => \{[^}]*popup_tray_menu\(tray, &menu\)/);
  });
});
