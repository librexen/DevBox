use serde::Serialize;
#[cfg(target_os = "macos")]
use std::sync::Mutex;
#[cfg(any(target_os = "macos", test))]
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Runtime};
#[cfg(target_os = "macos")]
use tauri_plugin_clipboard_manager::ClipboardExt;

#[cfg(any(target_os = "windows", target_os = "linux", test))]
mod native_selection;

const MAX_SELECTION_BYTES: usize = 64 * 1024;

#[cfg(any(target_os = "macos", test))]
const COPY_POLL_ATTEMPTS: usize = 30;
#[cfg(target_os = "macos")]
const COPY_POLL_INTERVAL: std::time::Duration = std::time::Duration::from_millis(10);
#[cfg(target_os = "macos")]
static CLIPBOARD_BRIDGE_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SelectedTextResult {
    pub(crate) ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) reason: Option<&'static str>,
    pub(crate) restored_clipboard: bool,
}

#[cfg(any(target_os = "macos", test))]
#[derive(Debug, Clone, PartialEq)]
enum ClipboardSnapshot {
    #[cfg(target_os = "macos")]
    Native(Vec<Vec<(String, Vec<u8>)>>),
    #[cfg(test)]
    Text(String),
}

#[cfg(any(target_os = "macos", test))]
trait SelectionClipboard {
    fn has_copy_access(&self) -> bool;
    fn snapshot(&self) -> Result<ClipboardSnapshot, ()>;
    fn write_marker(&mut self, marker: &str) -> Result<(), ()>;
    fn request_copy(&mut self) -> Result<(), ()>;
    fn read_text(&mut self) -> Result<String, ()>;
    fn restore(&mut self, snapshot: ClipboardSnapshot) -> Result<(), ()>;
    fn wait_for_copy(&self);
}

#[cfg(any(target_os = "macos", test))]
fn capture_selected_text_with(clipboard: &mut impl SelectionClipboard) -> SelectedTextResult {
    if !clipboard.has_copy_access() {
        return SelectedTextResult::failure("permission_denied", true);
    }
    let Ok(snapshot) = clipboard.snapshot() else {
        return SelectedTextResult::failure("clipboard_read_failed", true);
    };
    let marker = selection_marker();

    if clipboard.write_marker(&marker).is_err() || clipboard.request_copy().is_err() {
        return SelectedTextResult::failure("copy_failed", clipboard.restore(snapshot).is_ok());
    }

    let mut copied_text = None;
    let mut clipboard_read_failed = false;
    for _ in 0..COPY_POLL_ATTEMPTS {
        clipboard.wait_for_copy();
        match clipboard.read_text() {
            Ok(text) if text != marker => {
                copied_text = Some(text);
                break;
            }
            Ok(_) => {}
            Err(_) => clipboard_read_failed = true,
        }
    }

    let restored = clipboard.restore(snapshot).is_ok();
    if copied_text.is_none() && clipboard_read_failed {
        return SelectedTextResult::failure("clipboard_read_failed", restored);
    }
    SelectedTextResult::from_selection(copied_text, restored)
}

impl SelectedTextResult {
    fn from_selection(text: Option<String>, restored: bool) -> Self {
        match text {
            Some(value) if value.len() > MAX_SELECTION_BYTES => Self::failure("selection_too_long", restored),
            Some(value) if !value.trim().is_empty() => Self::success(value, restored),
            _ => Self::failure("empty_selection", restored),
        }
    }

    fn success(text: String, restored_clipboard: bool) -> Self {
        Self {
            ok: true,
            text: Some(text),
            reason: None,
            restored_clipboard,
        }
    }

    pub(crate) fn failure(reason: &'static str, restored_clipboard: bool) -> Self {
        Self {
            ok: false,
            text: None,
            reason: Some(reason),
            restored_clipboard,
        }
    }
}

#[cfg(any(target_os = "macos", test))]
fn selection_marker() -> String {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("devbox-selection-marker-{}-{timestamp}", std::process::id())
}

#[cfg(target_os = "macos")]
struct SystemSelectionClipboard<'a, R: Runtime> {
    app: &'a AppHandle<R>,
}

#[cfg(target_os = "macos")]
impl<R: Runtime> SelectionClipboard for SystemSelectionClipboard<'_, R> {
    fn has_copy_access(&self) -> bool {
        has_post_event_access()
    }

    fn snapshot(&self) -> Result<ClipboardSnapshot, ()> {
        snapshot_macos_pasteboard()
    }

    fn write_marker(&mut self, marker: &str) -> Result<(), ()> {
        self.app
            .clipboard()
            .write_text(marker)
            .map_err(|_| ())
    }

    fn request_copy(&mut self) -> Result<(), ()> {
        request_system_copy()
    }

    fn read_text(&mut self) -> Result<String, ()> {
        self.app.clipboard().read_text().map_err(|_| ())
    }

    fn restore(&mut self, snapshot: ClipboardSnapshot) -> Result<(), ()> {
        match snapshot {
            ClipboardSnapshot::Native(items) => restore_macos_pasteboard(items),
            #[cfg(test)]
            ClipboardSnapshot::Text(text) => self
                .app
                .clipboard()
                .write_text(text)
                .map_err(|_| ()),
        }
    }

    fn wait_for_copy(&self) {
        std::thread::sleep(COPY_POLL_INTERVAL);
    }
}

#[cfg(target_os = "macos")]
fn snapshot_macos_pasteboard() -> Result<ClipboardSnapshot, ()> {
    use objc2_app_kit::NSPasteboard;

    let pasteboard = NSPasteboard::generalPasteboard();
    let Some(items) = pasteboard.pasteboardItems() else {
        return Ok(ClipboardSnapshot::Native(Vec::new()));
    };
    let mut snapshot = Vec::with_capacity(items.len());

    for item in items.iter() {
        let types = item.types();
        let mut representations = Vec::with_capacity(types.len());
        for data_type in types.iter() {
            let data = item.dataForType(&data_type).ok_or(())?;
            representations.push((data_type.to_string(), data.to_vec()));
        }
        snapshot.push(representations);
    }

    Ok(ClipboardSnapshot::Native(snapshot))
}

#[cfg(target_os = "macos")]
fn restore_macos_pasteboard(items: Vec<Vec<(String, Vec<u8>)>>) -> Result<(), ()> {
    use objc2::runtime::ProtocolObject;
    use objc2_app_kit::{NSPasteboard, NSPasteboardItem, NSPasteboardWriting};
    use objc2_foundation::{NSArray, NSData, NSString};

    let pasteboard = NSPasteboard::generalPasteboard();
    if items.is_empty() {
        pasteboard.clearContents();
        return Ok(());
    }

    let mut restored_items = Vec::with_capacity(items.len());
    for representations in items {
        let item = NSPasteboardItem::new();
        for (data_type, bytes) in representations {
            let data_type = NSString::from_str(&data_type);
            let data = NSData::with_bytes(&bytes);
            if !item.setData_forType(&data, &data_type) {
                return Err(());
            }
        }
        restored_items.push(ProtocolObject::<dyn NSPasteboardWriting>::from_retained(item));
    }

    let objects = NSArray::from_retained_slice(&restored_items);
    pasteboard.clearContents();
    pasteboard.writeObjects(&objects).then_some(()).ok_or(())
}

#[cfg(target_os = "macos")]
pub(crate) fn capture_selected_text<R: Runtime>(app: &AppHandle<R>) -> SelectedTextResult {
    let _bridge_guard = CLIPBOARD_BRIDGE_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    capture_selected_text_with(&mut SystemSelectionClipboard { app })
}

#[cfg(target_os = "macos")]
fn request_system_copy() -> Result<(), ()> {
    use core_graphics::event::{CGEvent, CGEventFlags, CGEventTapLocation, KeyCode};
    use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .map_err(|_| ())?;
    let key_down = CGEvent::new_keyboard_event(source.clone(), KeyCode::ANSI_C, true)
        .map_err(|_| ())?;
    let key_up = CGEvent::new_keyboard_event(source, KeyCode::ANSI_C, false)
        .map_err(|_| ())?;

    key_down.set_flags(CGEventFlags::CGEventFlagCommand);
    key_up.set_flags(CGEventFlags::CGEventFlagCommand);
    key_down.post(CGEventTapLocation::HID);
    key_up.post(CGEventTapLocation::HID);
    Ok(())
}

#[cfg(target_os = "macos")]
fn has_post_event_access() -> bool {
    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGPreflightPostEventAccess() -> bool;
        fn CGRequestPostEventAccess() -> bool;
    }

    unsafe { CGPreflightPostEventAccess() || CGRequestPostEventAccess() }
}

#[cfg(any(target_os = "windows", target_os = "linux"))]
pub(crate) fn capture_selected_text<R: Runtime>(_app: &AppHandle<R>) -> SelectedTextResult {
    // These platforms expose selections directly. Never read or overwrite normal clipboard data.
    SelectedTextResult::from_selection(native_selection::read(), true)
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
pub(crate) fn capture_selected_text<R: Runtime>(_app: &AppHandle<R>) -> SelectedTextResult {
    SelectedTextResult::failure("empty_selection", true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn direct_selections_keep_exact_text_and_never_forward_oversized_input() {
        for text in [None, Some(" \n\t".into())] {
            assert_eq!(
                SelectedTextResult::from_selection(text, true),
                SelectedTextResult::failure("empty_selection", true)
            );
        }
        let text = " 😀 ".repeat(10_000);
        assert_eq!(
            SelectedTextResult::from_selection(Some(text.clone()), true),
            SelectedTextResult::success(text, true)
        );
        let limit = "a".repeat(MAX_SELECTION_BYTES);
        assert!(SelectedTextResult::from_selection(Some(limit.clone()), true).ok);
        assert_eq!(
            SelectedTextResult::from_selection(Some(limit + "a"), true),
            SelectedTextResult::failure("selection_too_long", true)
        );
    }

    struct FakeClipboard {
        current_text: String,
        copied_text: Option<String>,
        snapshot_error: bool,
        marker_error: bool,
        permission_denied: bool,
        restored_snapshot: Option<ClipboardSnapshot>,
    }

    impl SelectionClipboard for FakeClipboard {
        fn has_copy_access(&self) -> bool {
            !self.permission_denied
        }

        fn snapshot(&self) -> Result<ClipboardSnapshot, ()> {
            if self.snapshot_error {
                return Err(());
            }
            Ok(ClipboardSnapshot::Text(self.current_text.clone()))
        }

        fn write_marker(&mut self, marker: &str) -> Result<(), ()> {
            self.current_text = marker.to_owned();
            if self.marker_error { Err(()) } else { Ok(()) }
        }

        fn request_copy(&mut self) -> Result<(), ()> {
            if let Some(text) = &self.copied_text {
                self.current_text = text.clone();
            }
            Ok(())
        }

        fn read_text(&mut self) -> Result<String, ()> {
            Ok(self.current_text.clone())
        }

        fn restore(&mut self, snapshot: ClipboardSnapshot) -> Result<(), ()> {
            self.restored_snapshot = Some(snapshot);
            Ok(())
        }

        fn wait_for_copy(&self) {}
    }

    #[test]
    fn restores_after_a_partial_marker_write() {
        let mut clipboard = FakeClipboard {
            current_text: "keep".into(),
            copied_text: None,
            snapshot_error: false,
            marker_error: true,
            permission_denied: false,
            restored_snapshot: None,
        };
        let result = capture_selected_text_with(&mut clipboard);
        assert_eq!(result, SelectedTextResult::failure("copy_failed", true));
        assert_eq!(clipboard.restored_snapshot, Some(ClipboardSnapshot::Text("keep".into())));
    }

    #[test]
    fn avoids_sending_oversized_selections_to_the_webview() {
        let mut clipboard = FakeClipboard {
            current_text: "keep".into(),
            copied_text: Some("中".repeat(22_000)),
            snapshot_error: false,
            marker_error: false,
            permission_denied: false,
            restored_snapshot: None,
        };
        let result = capture_selected_text_with(&mut clipboard);
        assert_eq!(result, SelectedTextResult::failure("selection_too_long", true));
        assert_eq!(clipboard.restored_snapshot, Some(ClipboardSnapshot::Text("keep".into())));
    }

    #[test]
    fn captures_selected_text_and_restores_the_previous_clipboard() {
        let mut clipboard = FakeClipboard {
            current_text: "keep this clipboard value".into(),
            copied_text: Some(r#"{"name":"DevBox"}"#.into()),
            snapshot_error: false,
            marker_error: false,
            permission_denied: false,
            restored_snapshot: None,
        };

        let result = capture_selected_text_with(&mut clipboard);

        assert_eq!(
            result,
            SelectedTextResult {
                ok: true,
                text: Some(r#"{"name":"DevBox"}"#.into()),
                reason: None,
                restored_clipboard: true,
            }
        );
        assert_eq!(
            clipboard.restored_snapshot,
            Some(ClipboardSnapshot::Text("keep this clipboard value".into()))
        );
    }

    #[test]
    fn reports_an_empty_selection_and_restores_the_previous_clipboard() {
        let mut clipboard = FakeClipboard {
            current_text: "keep this clipboard value".into(),
            copied_text: None,
            snapshot_error: false,
            marker_error: false,
            permission_denied: false,
            restored_snapshot: None,
        };

        let result = capture_selected_text_with(&mut clipboard);

        assert_eq!(
            result,
            SelectedTextResult::failure("empty_selection", true)
        );
        assert_eq!(
            clipboard.restored_snapshot,
            Some(ClipboardSnapshot::Text("keep this clipboard value".into()))
        );
    }

    #[test]
    fn reports_permission_denial_without_touching_the_clipboard() {
        let mut clipboard = FakeClipboard {
            current_text: "keep this clipboard value".into(),
            copied_text: None,
            snapshot_error: false,
            marker_error: false,
            permission_denied: true,
            restored_snapshot: None,
        };

        let result = capture_selected_text_with(&mut clipboard);

        assert_eq!(
            result,
            SelectedTextResult::failure("permission_denied", true)
        );
        assert_eq!(clipboard.current_text, "keep this clipboard value");
        assert_eq!(clipboard.restored_snapshot, None);
    }

    #[test]
    fn leaves_the_clipboard_untouched_when_it_cannot_be_snapshotted() {
        let mut clipboard = FakeClipboard {
            current_text: "unsupported clipboard contents".into(),
            copied_text: Some(r#"{"name":"DevBox"}"#.into()),
            snapshot_error: true,
            marker_error: false,
            permission_denied: false,
            restored_snapshot: None,
        };

        let result = capture_selected_text_with(&mut clipboard);

        assert_eq!(
            result,
            SelectedTextResult::failure("clipboard_read_failed", true)
        );
        assert_eq!(clipboard.current_text, "unsupported clipboard contents");
        assert_eq!(clipboard.restored_snapshot, None);
    }
}
