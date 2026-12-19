use std::sync::mpsc;
use std::time::Duration;

#[cfg(any(target_os = "linux", target_os = "windows"))]
pub(super) fn read() -> Option<String> {
    use std::sync::Mutex;

    // The selection owner can hang. Bound both the wait and the number of live readers.
    static READER: Mutex<()> = Mutex::new(());
    read_with_timeout(Duration::from_millis(600), || {
        let _guard = READER.try_lock().ok()?;
        selected_text()
    })
}

fn read_with_timeout(
    timeout: Duration,
    read: impl FnOnce() -> Option<String> + Send + 'static,
) -> Option<String> {
    let (sender, receiver) = mpsc::channel();
    std::thread::Builder::new()
        .spawn(move || {
            let _ = sender.send(read());
        })
        .ok()?;
    receiver.recv_timeout(timeout).ok().flatten()
}

#[cfg(target_os = "linux")]
fn selected_text() -> Option<String> {
    use arboard::{Clipboard, GetExtLinux, LinuxClipboardKind};

    // PRIMARY contains the selection, CLIPBOARD would return the user's last copy.
    Clipboard::new()
        .ok()?
        .get()
        .clipboard(LinuxClipboardKind::Primary)
        .text()
        .ok()
}

#[cfg(target_os = "windows")]
fn selected_text() -> Option<String> {
    use windows::Win32::{
        System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED},
        UI::Accessibility::{CUIAutomation8, IUIAutomation2, IUIAutomationTextPattern, UIA_TextPatternId},
    };

    struct ComApartment;
    impl Drop for ComApartment {
        fn drop(&mut self) {
            // SAFETY: this guard is created only after successful initialization on this thread.
            unsafe { CoUninitialize() };
        }
    }

    // SAFETY: UI Automation runs on a dedicated MTA thread. All COM objects are
    // local to this call and drop before the apartment guard, including on error.
    unsafe {
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
            return None;
        }
        let _apartment = ComApartment;
        let automation: IUIAutomation2 =
            CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).ok()?;
        automation.SetConnectionTimeout(400).ok()?;
        automation.SetTransactionTimeout(400).ok()?;
        let mut element = automation.GetFocusedElement().ok()?;
        let pid = element.CurrentProcessId().ok()?;
        // A browser may focus a child of the document that owns the text pattern.
        for _ in 0..8 {
            if element.CurrentProcessId().ok()? != pid || element.CurrentIsPassword().ok()?.as_bool() {
                return None;
            }
            if let Ok(pattern) = element.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId) {
                let ranges = pattern.GetSelection().ok()?;
                let mut text = String::new();
                for index in 0..ranges.Length().ok()? {
                    let range = ranges.GetElement(index).ok()?;
                    // Read one extra code unit so a truncated prefix cannot be treated as valid input.
                    let remaining = super::MAX_SELECTION_BYTES - text.len();
                    let part = range.GetText((remaining + 1) as i32).ok()?;
                    if part.is_empty() {
                        continue;
                    }
                    if !text.is_empty() {
                        text.push('\n');
                    }
                    text.push_str(&String::from_utf16_lossy(&part));
                    if text.len() > super::MAX_SELECTION_BYTES {
                        break;
                    }
                }
                return Some(text);
            }
            element = automation
                .ControlViewWalker().ok()?
                .GetParentElement(&element).ok()?;
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_selection_or_falls_back_when_the_owner_does_not_respond() {
        let result = read_with_timeout(Duration::from_secs(1), || Some("选区".into()));
        assert_eq!(result.as_deref(), Some("选区"));
        let (release, wait) = mpsc::channel();
        let result = read_with_timeout(Duration::from_millis(10), move || wait.recv().ok());
        assert_eq!(result, None);
        drop(release);
    }
}
