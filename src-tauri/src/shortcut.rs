use crate::{clipboard_bridge::capture_selected_text, show_window, SHORTCUT_SELECTION_EVENT};
use serde::Serialize;
use std::{
    fs, io,
    path::Path,
    sync::{atomic::{AtomicBool, Ordering}, Mutex},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const CONFIG_FILE: &str = "shortcut.txt";
const CONFLICT: &str = "无法注册此快捷键，可能已被系统或其他应用占用。请换一个组合。";
const SAVE_FAILED: &str = "无法保存快捷键，请检查配置目录的写入权限。";

fn default_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::ALT), Code::KeyD)
}

fn parse(value: &str) -> Result<Shortcut, &'static str> {
    let shortcut: Shortcut = value.trim().parse().map_err(|_| "无法识别此快捷键")?;
    if !shortcut.mods.intersects(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SUPER) {
        return Err("请使用除 Shift 之外的至少一个修饰键");
    }
    // Preserve the system Copy binding. On macOS selection capture also synthesizes Copy.
    let copy = if cfg!(target_os = "macos") { Modifiers::SUPER } else { Modifiers::CONTROL };
    if shortcut.matches(copy, Code::KeyC) {
        return Err("请保留系统复制快捷键，换一个组合。");
    }
    Ok(shortcut)
}

fn load(dir: &Path) -> Shortcut {
    fs::read_to_string(dir.join(CONFIG_FILE))
        .ok()
        .and_then(|value| parse(&value).ok())
        .unwrap_or_else(default_shortcut)
}

fn save(dir: &Path, shortcut: Shortcut) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let temp = dir.join("shortcut.tmp");
    fs::write(&temp, shortcut.to_string())?;
    fs::rename(temp, dir.join(CONFIG_FILE))
}

struct Binding {
    current: Shortcut,
    registered: bool,
}

struct Shortcuts {
    binding: Mutex<Binding>,
    recording: AtomicBool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutInfo {
    current: String,
    default_shortcut: String,
    registered: bool,
    is_mac: bool,
}

impl Binding {
    fn info(&self) -> ShortcutInfo {
        ShortcutInfo {
            current: self.current.to_string(),
            default_shortcut: default_shortcut().to_string(),
            registered: self.registered,
            is_mac: cfg!(target_os = "macos"),
        }
    }

    fn change(
        &mut self,
        next: Shortcut,
        dir: &Path,
        register: impl Fn(Shortcut) -> Result<(), &'static str>,
        unregister: impl Fn(Shortcut) -> Result<(), &'static str>,
    ) -> Result<(), &'static str> {
        if self.registered && next == self.current {
            return Ok(());
        }
        // Keep the old binding live through registration and the atomic file replacement.
        register(next)?;
        if save(dir, next).is_err() {
            unregister(next)?;
            return Err(SAVE_FAILED);
        }
        if self.registered {
            if let Err(error) = unregister(self.current) {
                let restored = save(dir, self.current);
                unregister(next)?;
                restored.map_err(|_| SAVE_FAILED)?;
                return Err(error);
            }
        }
        self.current = next;
        self.registered = true;
        Ok(())
    }
}

fn register(app: &AppHandle, shortcut: Shortcut) -> Result<(), &'static str> {
    app.global_shortcut().on_shortcut(shortcut, |app, _, event| {
        if event.state != ShortcutState::Released {
            return;
        }
        if app.state::<Shortcuts>().recording.load(Ordering::Relaxed)
            && app.get_webview_window("main").is_some_and(|w| w.is_focused().unwrap_or(false))
        {
            return;
        }
        let app = app.clone();
        std::thread::spawn(move || {
            let selection = capture_selected_text(&app);
            let _ = show_window(&app);
            let _ = app.emit(SHORTCUT_SELECTION_EVENT, selection);
        });
    }).map_err(|_| CONFLICT)
}

pub fn setup(app: &AppHandle) {
    let current = app.path().app_config_dir().map(|dir| load(&dir)).unwrap_or_else(|_| default_shortcut());
    app.manage(Shortcuts {
        binding: Mutex::new(Binding { current, registered: false }),
        recording: AtomicBool::new(false),
    });
    let registered = register(app, current).is_ok();
    app.state::<Shortcuts>().binding.lock().unwrap().registered = registered;
}

#[tauri::command]
pub fn get_global_shortcut(app: AppHandle) -> ShortcutInfo {
    app.state::<Shortcuts>().binding.lock().unwrap().info()
}

#[tauri::command]
pub fn set_shortcut_recording(app: AppHandle, recording: bool) {
    app.state::<Shortcuts>().recording.store(recording, Ordering::Relaxed);
}

#[tauri::command]
pub fn set_global_shortcut(app: AppHandle, shortcut: String) -> Result<ShortcutInfo, &'static str> {
    let next = parse(&shortcut)?;
    let dir = app.path().app_config_dir().map_err(|_| SAVE_FAILED)?;
    let state: State<Shortcuts> = app.state();
    let mut binding = state.binding.lock().unwrap();
    binding.change(next, &dir, |key| register(&app, key), |key| {
        app.global_shortcut().unregister(key).map_err(|_| "无法释放快捷键，请重启 DevBox 后重试。")
    })?;
    Ok(binding.info())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    fn active() -> Binding {
        Binding { current: default_shortcut(), registered: true }
    }

    #[test]
    fn default_and_parser_protect_typing_and_copy() {
        assert!(default_shortcut().matches(Modifiers::ALT, Code::KeyD));
        assert_eq!(default_shortcut().to_string(), "alt+KeyD");
        assert!(parse("control+alt+KeyK").is_ok());
        assert!(parse("shift+super+Space").is_ok());
        for bad in ["KeyA", "shift+KeyB", "alt", "super+KeyK+KeyL", "alt+garbage"] {
            assert!(parse(bad).is_err());
        }
        assert!(parse(if cfg!(target_os = "macos") { "super+KeyC" } else { "ctrl+C" }).is_err());
    }

    #[test]
    fn conflict_and_write_error_keep_old_binding() {
        let mut binding = active();
        let next = parse("control+alt+KeyK").unwrap();
        let invalid_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml");
        let conflict = binding.change(next, &invalid_dir, |_| Err(CONFLICT), |_| panic!());
        assert_eq!(conflict, Err(CONFLICT));
        let failure = binding.change(next, &invalid_dir, |_| Ok(()), |key| {
            assert_eq!(key, next);
            Ok(())
        });
        assert_eq!(failure, Err(SAVE_FAILED));
        assert_eq!(binding.current, default_shortcut());
        assert!(binding.registered);
    }

    #[test]
    fn replace_persist_retry_and_reset() {
        let dir = std::env::temp_dir().join(format!("devbox-shortcut-test-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        assert_eq!(load(&dir), default_shortcut());
        fs::write(dir.join(CONFIG_FILE), "invalid").unwrap();
        assert_eq!(load(&dir), default_shortcut());

        let mut binding = active();
        let next = parse("control+alt+KeyK").unwrap();
        let calls = RefCell::new(vec![]);
        binding.change(next, &dir,
            |key| { calls.borrow_mut().push(("register", key)); Ok(()) },
            |key| { calls.borrow_mut().push(("unregister", key)); Ok(()) },
        ).unwrap();
        assert_eq!(calls.into_inner(), [("register", next), ("unregister", default_shortcut())]);
        assert_eq!(load(&dir), next);
        binding.change(next, &dir, |_| panic!(), |_| panic!()).unwrap();

        binding.registered = false;
        binding.change(next, &dir, |_| Ok(()), |_| panic!()).unwrap();
        assert!(binding.registered);
        binding.change(default_shortcut(), &dir, |_| Ok(()), |_| Ok(())).unwrap();
        assert_eq!(load(&dir), default_shortcut());
        fs::remove_file(dir.join(CONFIG_FILE)).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
