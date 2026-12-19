mod clipboard_bridge;
mod ip;
mod network;
mod shortcut;

use tauri::{AppHandle, Emitter, Manager, WindowEvent};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

const SHORTCUT_SELECTION_EVENT: &str = "shortcut-selection";

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            ip::lookup_ip,
            ip::open_ip_provider,
            network::send_http_request,
            network::check_tcp,
            shortcut::get_global_shortcut,
            shortcut::set_global_shortcut,
            shortcut::set_shortcut_recording,
        ])
        .setup(|app| {
            setup_tray(app.handle())?;
            shortcut::setup(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() != "main" {
                    return;
                }
                api.prevent_close();
                if let Err(error) = window.hide() {
                    eprintln!("failed to hide DevBox: {error}");
                    return;
                }
                #[cfg(target_os = "macos")]
                if let Err(error) = window
                    .app_handle()
                    .set_activation_policy(tauri::ActivationPolicy::Accessory)
                {
                    eprintln!("failed to hide DevBox from the Dock: {error}");
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building DevBox");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } = event
        {
            let _ = show_window(app_handle);
        }

        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示 DevBox", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "打开设置", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &settings, &quit])?;

    // Attaching a menu to NSStatusItem lets AppKit open it on a primary click.
    // On macOS we pop it up explicitly only for the secondary click below.
    #[cfg(target_os = "macos")]
    let tray = TrayIconBuilder::new()
        .icon(tauri::include_image!("icons/tray-template.png"))
        .icon_as_template(true);
    #[cfg(not(target_os = "macos"))]
    let tray = TrayIconBuilder::new()
        .icon(tauri::include_image!("icons/icon.png"))
        .menu(&menu);

    let tray = tray
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                let _ = show_window(app);
            }
            "settings" => {
                let _ = show_window(app);
                let _ = app.emit("open-settings", ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(move |tray, event| {
            let TrayIconEvent::Click {
                button,
                button_state: MouseButtonState::Up,
                ..
            } = event
            else {
                return;
            };
            let app = tray.app_handle();
            match button {
                MouseButton::Left => {
                    if let Err(error) = show_window(app) {
                        eprintln!("failed to show DevBox: {error}");
                    }
                }
                #[cfg(target_os = "macos")]
                MouseButton::Right => {
                    if let Err(error) = popup_tray_menu(tray, &menu) {
                        eprintln!("failed to open the DevBox tray menu: {error}");
                    }
                }
                _ => {}
            }
        })
        .build(app)?;
    // Setting the tooltip after creation also refreshes the macOS click target's frame.
    tray.set_tooltip(Some("DevBox"))?;
    Ok(())
}

#[cfg(target_os = "macos")]
fn popup_tray_menu(tray: &tauri::tray::TrayIcon, menu: &Menu<tauri::Wry>) -> tauri::Result<()> {
    // With no explicit position AppKit uses the pointer, even when the window is hidden.
    if let Some(window) = tray.app_handle().get_webview_window("main") {
        window.popup_menu(menu)?;
    }
    // tray-icon clears its own highlight on left mouse-up only.
    tray.with_inner_tray_icon(|icon| {
        if let (Some(item), Some(mtm)) = (icon.ns_status_item(), objc2::MainThreadMarker::new()) {
            if let Some(button) = item.button(mtm) {
                button.highlight(false);
            }
        }
    })
}

fn show_window(app: &AppHandle) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("main_window_missing")?;
    #[cfg(target_os = "macos")]
    {
        app.set_activation_policy(tauri::ActivationPolicy::Regular)
            .map_err(|error| error.to_string())?;
        app.show().map_err(|error| error.to_string())?;
    }

    window.show().map_err(|error| error.to_string())?;
    window.unminimize().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())?;
    Ok(())
}
