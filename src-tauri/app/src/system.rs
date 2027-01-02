//! The parts that each system does in its own way. Windows is what Perflw is made for; the rest is enough to build and try it on Linux.
use crate::host::Shared;
use serde_json::Value;
use std::sync::Arc;
use tauri::WebviewWindow;

#[cfg(windows)]
mod here {
    use super::*;
    use std::ffi::c_void;
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::{NavigationStartingEventHandler, PermissionRequestedEventHandler, ProcessFailedEventHandler};
    use windows::core::Interface;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE};
    use windows_sys::Win32::System::Threading::{CreateEventW, OpenProcess, SetEvent, WaitForSingleObject, INFINITE, PROCESS_SYNCHRONIZE};
    use windows_sys::Win32::UI::Controls::{TaskDialogIndirect, TASKDIALOGCONFIG, TASKDIALOG_BUTTON, TDF_ALLOW_DIALOG_CANCELLATION, TDF_POSITION_RELATIVE_TO_WINDOW, TD_INFORMATION_ICON, TD_WARNING_ICON};
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, MessageBoxW, IDCANCEL, MB_ICONERROR, MB_OK, SW_SHOWNORMAL};

    fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain([0]).collect() }

    /// Held by the first Perflw with this data folder. The second one knocks and ends. Windows lets go of it when the program ends.
    pub struct Only(#[allow(dead_code)] HANDLE);
    unsafe impl Send for Only {}
    pub fn only(folder: &str, knocked: impl Fn() + Send + 'static) -> Option<Only> {
        let mut sum: u64 = 0xcbf29ce484222325; // FNV-1a: a name may hold no backslash
        for b in folder.to_lowercase().bytes() { sum = (sum ^ b as u64).wrapping_mul(0x100000001b3); }
        let name = wide(&format!("Local\\perflw-{sum:016x}"));
        unsafe {
            let event = CreateEventW(std::ptr::null(), 0, 0, name.as_ptr()); if event.is_null() { return Some(Only(event)); }
            if GetLastError() == ERROR_ALREADY_EXISTS { AllowSetForegroundWindow(u32::MAX); SetEvent(event); CloseHandle(event); return None; }
            let at = event as usize;
            std::thread::spawn(move || while WaitForSingleObject(at as HANDLE, INFINITE) == 0 { knocked(); });
            Some(Only(event))
        }
    }
    /// After "take a copy back" the app starts again: the new one waits until the old one has let go of the databases.
    pub fn wait_for(pid: u32, ms: u32) { unsafe { let p = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid); if !p.is_null() { WaitForSingleObject(p, ms); CloseHandle(p); } } }

    /// Settings that Tauri has no words for: no browser menus and keys, no frame that leaves its page, no permission but the microphone for its own page (src/microphone.js), and news when the page dies.
    pub fn settle(window: &WebviewWindow, shared: Arc<Shared>) {
        let _ = window.with_webview(move |view| unsafe {
            let _: windows::core::Result<()> = (|| {
                let web = view.controller().CoreWebView2()?; let mut token = 0i64;
                let mut pid = 0u32; if web.BrowserProcessId(&mut pid).is_ok() { shared.browser.store(pid, std::sync::atomic::Ordering::SeqCst); }
                let settings = web.Settings()?;
                settings.SetAreDefaultContextMenusEnabled(false)?; settings.SetIsZoomControlEnabled(false)?;
                if let Ok(s) = settings.cast::<ICoreWebView2Settings3>() { s.SetAreBrowserAcceleratorKeysEnabled(false)?; }
                if let Ok(s) = settings.cast::<ICoreWebView2Settings4>() { s.SetIsPasswordAutosaveEnabled(false)?; s.SetIsGeneralAutofillEnabled(false)?; }
                if let Ok(s) = settings.cast::<ICoreWebView2Settings5>() { s.SetIsPinchZoomEnabled(false)?; }
                if let Ok(s) = settings.cast::<ICoreWebView2Settings6>() { s.SetIsSwipeNavigationEnabled(false)?; }
                if let Ok(s) = settings.cast::<ICoreWebView2Settings8>() { s.SetIsReputationCheckingRequired(false)?; }
                let kept = |args: Option<ICoreWebView2NavigationStartingEventArgs>| -> windows::core::Result<()> {
                    let Some(args) = args else { return Ok(()) }; let mut uri = windows::core::PWSTR::null(); args.Uri(&mut uri)?;
                    let to = webview2_com::take_pwstr(uri); if !to.starts_with("http://perflw-sandbox.localhost/") { args.SetCancel(true)?; } Ok(())
                };
                web.add_FrameNavigationStarting(&NavigationStartingEventHandler::create(Box::new(move |_, args| kept(args))), &mut token)?;
                web.add_PermissionRequested(&PermissionRequestedEventHandler::create(Box::new(|_, args| {
                    let Some(a) = args else { return Ok(()) }; let mut kind = COREWEBVIEW2_PERMISSION_KIND::default(); a.PermissionKind(&mut kind)?; let mut uri = windows::core::PWSTR::null(); a.Uri(&mut uri)?;
                    let own = kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE && webview2_com::take_pwstr(uri).starts_with("http://tauri.localhost/");
                    a.SetState(if own { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY })
                })), &mut token)?;
                web.add_ProcessFailed(&ProcessFailedEventHandler::create(Box::new(move |_, args| {
                    let Some(args) = args else { return Ok(()) }; let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default(); args.ProcessFailedKind(&mut kind)?;
                    if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED { shared.signal("page-gone", "crashed"); }
                    if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED { shared.close_asked(); } // nothing is left to show anything
                    Ok(())
                })), &mut token)?;
                Ok(())
            })();
        });
    }
    /// Another program is in front: the browser half may give back the memory of what it only keeps to be quick. Nothing stops, and nothing is lost.
    pub fn rest(window: &WebviewWindow, on: bool) {
        let level = if on { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
        let _ = window.with_webview(move |view| unsafe { if let Ok(web) = view.controller().CoreWebView2().and_then(|w| w.cast::<ICoreWebView2_19>()) { let _ = web.SetMemoryUsageTargetLevel(level); } });
    }
    pub fn mute(window: &WebviewWindow, on: bool) {
        let _ = window.with_webview(move |view| unsafe { if let Ok(web) = view.controller().CoreWebView2().and_then(|w| w.cast::<ICoreWebView2_8>()) { let _ = web.SetIsMuted(on); } });
    }
    /// A question with its own buttons. Enter presses the one named as default; Escape and the cross count as the one named for that.
    pub fn message(window: Option<&WebviewWindow>, o: &Value) -> u32 {
        let text = |k: &str| wide(o[k].as_str().unwrap_or("")); let (title, main, detail) = (text("title"), text("message"), text("detail"));
        let labels: Vec<Vec<u16>> = o["buttons"].as_array().into_iter().flatten().map(|b| wide(b.as_str().unwrap_or(""))).collect();
        let buttons: Vec<TASKDIALOG_BUTTON> = labels.iter().enumerate().map(|(i, l)| TASKDIALOG_BUTTON { nButtonID: 100 + i as i32, pszButtonText: l.as_ptr() }).collect();
        let cancel = o["cancelId"].as_u64().unwrap_or(0) as u32; let mut pressed = 0;
        unsafe {
            let mut c: TASKDIALOGCONFIG = std::mem::zeroed();
            c.cbSize = size_of::<TASKDIALOGCONFIG>() as u32;
            c.hwndParent = window.and_then(|w| w.hwnd().ok()).map(|h| h.0 as *mut c_void).unwrap_or(std::ptr::null_mut());
            c.dwFlags = TDF_ALLOW_DIALOG_CANCELLATION | TDF_POSITION_RELATIVE_TO_WINDOW;
            c.pszWindowTitle = title.as_ptr(); c.pszMainInstruction = main.as_ptr(); if detail.len() > 1 { c.pszContent = detail.as_ptr(); }
            c.Anonymous1.pszMainIcon = if o["type"] == "warning" { TD_WARNING_ICON } else { TD_INFORMATION_ICON };
            c.cButtons = buttons.len() as u32; c.pButtons = buttons.as_ptr(); c.nDefaultButton = 100 + o["defaultId"].as_i64().unwrap_or(0) as i32;
            if TaskDialogIndirect(&c, &mut pressed, std::ptr::null_mut(), std::ptr::null_mut()) != 0 || pressed == IDCANCEL || pressed < 100 { return cancel; }
        }
        (pressed - 100) as u32
    }
    pub fn error_box(title: &str, text: &str) { unsafe { MessageBoxW(std::ptr::null_mut(), wide(text).as_ptr(), wide(title).as_ptr(), MB_OK | MB_ICONERROR); } }
    pub fn open(what: &str) -> Result<(), String> {
        let done = unsafe { ShellExecuteW(std::ptr::null_mut(), wide("open").as_ptr(), wide(what).as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) } as usize;
        if done > 32 { Ok(()) } else { Err(match done { 2 | 3 => "The file was not found.", 5 => "Windows did not allow that.", 31 => "No app on this computer opens this kind of file.", _ => "Failed to open path" }.into()) }
    }
}

#[cfg(not(windows))]
mod here {
    use super::*;
    use std::os::fd::AsRawFd;
    pub struct Only(#[allow(dead_code)] std::fs::File);
    pub fn only(folder: &str, _knocked: impl Fn() + Send + 'static) -> Option<Only> {
        let _ = std::fs::create_dir_all(folder); let file = std::fs::File::create(std::path::Path::new(folder).join(".perflw-lock")).ok()?;
        (unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } == 0).then_some(Only(file))
    }
    pub fn wait_for(pid: u32, ms: u32) { for _ in 0..ms / 100 { if unsafe { libc::kill(pid as i32, 0) } != 0 { break; } std::thread::sleep(std::time::Duration::from_millis(100)); } }
    pub fn settle(_window: &WebviewWindow, _shared: Arc<Shared>) {}
    pub fn rest(_window: &WebviewWindow, _on: bool) {}
    pub fn mute(_window: &WebviewWindow, _on: bool) {}
    pub fn message(_window: Option<&WebviewWindow>, o: &Value) -> u32 { o["cancelId"].as_u64().unwrap_or(0) as u32 }
    pub fn error_box(title: &str, text: &str) { rfd::MessageDialog::new().set_title(title).set_description(text).set_level(rfd::MessageLevel::Error).show(); }
    pub fn open(what: &str) -> Result<(), String> { std::process::Command::new("xdg-open").arg(what).spawn().map(|_| ()).map_err(|e| e.to_string()) }
}
pub use here::*;
