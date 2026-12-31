//! What the rules can ask of the window and the computer (engine/js/electron.js calls these by name).
use crate::system;
use perflw_engine::{Disk, Host, Msg, Sources};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::SeqCst};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const HOOKS: bool = cfg!(feature = "test-hooks");
const PAGE: &str = "src/index.html";
/// Nothing leaves this computer (ADR-031): no name but its own is looked up, and anything else is sent to a closed port. `disable-features`
/// is what wry sets by itself when no arguments are given. Calls between browsers (WebRTC) may only use that closed port too.
const LOCKED: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --force-webrtc-ip-handling-policy=disable_non_proxied_udp --webrtc-ip-handling-policy=disable_non_proxied_udp --proxy-server=127.0.0.1:9 --host-resolver-rules=\"MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]\" --disable-background-networking --disable-component-update --autoplay-policy=no-user-gesture-required";

type Later = Box<dyn FnOnce(Result<(String, Option<Vec<u8>>), String>) + Send>;
struct Job { args: Value, bytes: Option<Vec<u8>>, reply: Later, taken: bool, tries: u8 }

pub fn own_page(url: &Url) -> bool {
    let place = (url.scheme(), url.host_str().unwrap_or(""));
    (place == ("tauri", "localhost") || (cfg!(windows) && place == ("http", "tauri.localhost"))) && url.path() == format!("/{PAGE}")
}
pub struct Shared {
    /// Counts how often the window came to the front or left it, and whether it gave memory back since (`front`).
    turns: AtomicU32, resting: AtomicBool,
    /// What every request of the page has to carry; new at each start.
    pub key: String,
    args: Vec<String>, app: Mutex<Option<AppHandle>>, rules: Mutex<Option<Sender<Msg>>>, waiting: Mutex<Vec<Msg>>,
    jobs: Mutex<BTreeMap<u32, Job>>, next: AtomicU32, data: Mutex<Option<PathBuf>>, relaunch: AtomicBool, maximized: AtomicBool, pub browser: AtomicU32, lock: Mutex<Option<(String, Option<system::Only>)>>,
    ahead: Mutex<Option<(Value, std::thread::JoinHandle<Result<(), String>>)>>,
}
impl Shared {
    pub fn new(args: Vec<String>) -> Self {
        let mut key = [0u8; 24]; getrandom::fill(&mut key).expect("random numbers");
        Shared { turns: AtomicU32::new(0), resting: AtomicBool::new(false), key: key.iter().map(|b| format!("{b:02x}")).collect(), args, app: Default::default(), rules: Default::default(), waiting: Default::default(), jobs: Default::default(), next: AtomicU32::new(1), data: Default::default(),
            relaunch: AtomicBool::new(false), maximized: AtomicBool::new(false), browser: AtomicU32::new(0), lock: Default::default(), ahead: Default::default() }
    }
    /// The window came to the front, or another program did. After half a minute behind another one it gives memory back (system::rest).
    pub fn front(self: &Arc<Self>, yes: bool) {
        let turn = self.turns.fetch_add(1, SeqCst) + 1;
        if yes { if self.resting.swap(false, SeqCst) { if let Some(w) = self.window() { system::rest(&w, false); } } return; }
        let shared = self.clone(); let after = if HOOKS && std::env::var_os("PERFLW_TEST_REST").is_some() { 1 } else { 30 };
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(after));
            if shared.turns.load(SeqCst) == turn { if let Some(w) = shared.window() { shared.resting.store(true, SeqCst); perflw_engine::times::mark("resting"); system::rest(&w, true); } }
        });
    }
    pub fn set_app(&self, app: AppHandle) { *self.app.lock().unwrap() = Some(app); }
    pub fn set_rules(&self, tx: Sender<Msg>) { let mut rules = self.rules.lock().unwrap(); for m in self.waiting.lock().unwrap().drain(..) { let _ = tx.send(m); } *rules = Some(tx); }
    /// To the rules. What comes before they are there waits for them.
    pub fn tell(&self, m: Msg) { match &*self.rules.lock().unwrap() { Some(tx) => { let _ = tx.send(m); } None => self.waiting.lock().unwrap().push(m) } }
    pub fn signal(&self, name: &str, text: &str) { self.tell(Msg::Signal { name: name.into(), text: text.into() }); }
    fn app(&self) -> AppHandle { self.app.lock().unwrap().clone().expect("the app") }
    fn window(&self) -> Option<WebviewWindow> { self.app().get_webview_window("main") }
    fn news(&self, channel: &str, text: &str) { if let Some(w) = self.window() { let _ = w.eval(format!("window.__perflwNews&&__perflwNews({},{})", json!(channel), json!(text))); } }

    /// The window goes at once. The rules end by themselves; if they hang, the program still ends.
    pub fn close_asked(&self) {
        if let Some(w) = self.window() { let _ = w.hide(); }
        self.signal("close", "");
        std::thread::spawn(|| { std::thread::sleep(Duration::from_secs(20)); std::process::exit(1); });
    }
    pub fn sized(&self) {
        let Some(w) = self.window() else { return }; let now = w.is_maximized().unwrap_or(false);
        if self.maximized.swap(now, SeqCst) != now { self.signal("maximized", if now { "true" } else { "false" }); }
    }
    /// The rules are done and the databases closed. The browser half ends a moment after the window; waiting for it lets go of its files.
    pub fn ended(&self) {
        if let Some((_, begun)) = self.ahead.lock().unwrap().take() { let _ = begun.join(); }
        if let Some(w) = self.window() { let _ = w.destroy(); }
        match self.browser.load(SeqCst) { 0 => {} pid => system::wait_for(pid, 5000) }
        if self.relaunch.load(SeqCst) {
            if let Ok(exe) = std::env::current_exe() { let _ = std::process::Command::new(exe).args(self.args.iter().filter(|a| !a.starts_with("--after="))).arg(format!("--after={}", std::process::id())).spawn(); }
        }
    }

    // ── PDFs, read by the page (app/js/reader.mjs)
    fn pdf(&self, args: Value, bytes: Option<Vec<u8>>, reply: Later) {
        let id = self.next.fetch_add(1, SeqCst);
        self.jobs.lock().unwrap().insert(id, Job { args, bytes, reply, taken: false, tries: 0 });
        self.news("page:pdf", &id.to_string());
    }
    /// The page itself: it is there, it takes a job, it has done one.
    pub fn page_says(&self, channel: &str, text: &str, mut block: Vec<u8>) -> (String, Vec<u8>) {
        let said: Value = serde_json::from_str(text).unwrap_or_default();
        match channel {
            "page:hello" => {
                perflw_engine::times::mark("page ready");
                // A page that was loaded again knows nothing of the PDFs it was given: they are given once more, but not a third time.
                let mut lost = Vec::new(); let mut again = Vec::new();
                { let mut jobs = self.jobs.lock().unwrap();
                  for (id, job) in jobs.iter_mut() { if job.taken { job.tries += 1; job.taken = false; } if job.tries > 1 { lost.push(*id); } else { again.push(*id); } }
                  for id in lost { if let Some(job) = jobs.remove(&id) { (job.reply)(Err("The PDF reader stopped.".into())); } } }
                for id in again { self.news("page:pdf", &id.to_string()); }
                self.signal("page-ready", "");
                ("{}".into(), vec![])
            }
            "page:take" => {
                let mut jobs = self.jobs.lock().unwrap();
                let Some(job) = said.as_u64().and_then(|id| jobs.get_mut(&(id as u32))) else { return ("{\"value\":null}".into(), vec![]) };
                job.taken = true; let mut value = job.args.clone(); let bytes = job.bytes.clone();
                if let Some(b) = &bytes { value["bytes"] = json!({ "$": "B", "v": [0, b.len()] }); }
                (json!({ "value": value }).to_string(), bytes.unwrap_or_default())
            }
            "page:done" => {
                let job = said["id"].as_u64().and_then(|id| self.jobs.lock().unwrap().remove(&(id as u32)));
                if let Some(job) = job {
                    (job.reply)(match said.get("failed") {
                        Some(m) if !m.is_null() => Err(m.as_str().unwrap_or("The PDF could not be read.").into()),
                        _ => { let bytes = if said["bytes"].is_null() { None } else { Some(std::mem::take(&mut block)) }; Ok((said["value"].to_string(), bytes)) }
                    });
                }
                ("{}".into(), vec![])
            }
            "page:log" => { if HOOKS { eprintln!("page: {}", said.as_str().unwrap_or("")); } ("{}".into(), vec![]) }
            _ => ("{}".into(), vec![]),
        }
    }

    fn folder(&self) -> PathBuf {
        // A folder of its own, so that this version and the Electron one never open the same databases.
        let base = if cfg!(windows) { std::env::var_os("APPDATA").map(PathBuf::from) } else { std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config"))) };
        base.unwrap_or_else(std::env::temp_dir).join("Perflw Tauri")
    }
    /// Is this the first Perflw with this folder of data? Asked once by `ahead`, and again by the rules.
    fn first(self: &Arc<Self>, folder: &str) -> bool {
        let mut lock = self.lock.lock().unwrap();
        if lock.as_ref().is_none_or(|(known, _)| known != folder) { let shared = self.clone(); *lock = Some((folder.into(), system::only(folder, move || shared.signal("second-instance", "")))); }
        lock.as_ref().is_some_and(|(_, held)| held.is_some())
    }
    /// The browser half takes the longest to start, so its window is made while the rules are still being read and the databases opened.
    /// It is hidden, and what its page asks waits for the rules. main.js names the same size; if not, the window is made again.
    pub fn begin(self: &Arc<Self>) {
        if let Some(folder) = std::env::var_os("PERFLW_TEST_USER_DATA").filter(|_| HOOKS) { *self.data.lock().unwrap() = Some(std::path::absolute(folder).unwrap_or_default()); }
        let folder = self.data.lock().unwrap().clone().unwrap_or_else(|| self.folder().join("data"));
        if !self.first(&folder.to_string_lossy()) { return; }
        let o = json!({ "width": 1440, "height": 927, "minWidth": 960, "minHeight": 620, "title": "Perflw", "color": "#131313" });
        let (shared, same) = (self.clone(), o.clone()); *self.ahead.lock().unwrap() = Some((o, std::thread::spawn(move || shared.make_window(&same))));
    }
    fn make_window(self: &Arc<Self>, o: &Value) -> Result<(), String> {
        let mut args = LOCKED.to_string();
        if HOOKS { if let Ok(more) = std::env::var("PERFLW_TEST_ARGS") { // settings to compare (test/tauri-weight.js); features join the list, as only the last list counts
            let (features, rest): (Vec<&str>, Vec<&str>) = more.split_whitespace().partition(|a| a.starts_with("+"));
            for f in features { args = args.replace("--disable-features=", &format!("--disable-features={},", &f[1..])); }
            for a in rest { args.push(' '); args.push_str(a); }
        } }
        if HOOKS { for a in &self.args { if a.starts_with("--remote-debugging-port=") || a.starts_with("--log-net-log=") || a.starts_with("--disable-b") || a.starts_with("--disable-renderer") { args.push_str(&format!(" \"{a}\"")); } } }
        let data = self.data.lock().unwrap().clone().unwrap_or_else(|| self.folder().join("data")).join("webview");
        let number = |key: &str| o[key].as_f64().unwrap_or(0.0);
        // Never larger than what the screen leaves free, as in Electron.
        let (mut width, mut height) = (number("width"), number("height"));
        if let Ok(Some(m)) = self.app().primary_monitor() { let free = m.work_area().size.to_logical::<f64>(m.scale_factor()); width = width.min(free.width); height = height.min(free.height); }
        let script = format!("(()=>{{'use strict';const KEY='{}';", self.key) + concat!("const box={};((globalThis)=>{", include_str!("../../engine/js/codec.js"), "\n})(box);const preload=(require)=>{", include_str!("../../../src/preload.js"), "\n};", include_str!("../js/bridge.js"), "\n})();");
        let window = WebviewWindowBuilder::new(&self.app(), "main", WebviewUrl::App(PAGE.into()))
            .title(o["title"].as_str().unwrap_or("Perflw")).inner_size(width, height).min_inner_size(number("minWidth"), number("minHeight")).center()
            .decorations(false).visible(false).background_color(color(o["color"].as_str().unwrap_or("#131313")))
            .initialization_script(script).additional_browser_args(&args).data_directory(data)
            .disable_drag_drop_handler() // the pages handle what is dropped on them
            .browser_extensions_enabled(false).general_autofill_enabled(false).zoom_hotkeys_enabled(false).devtools(HOOKS)
            .on_navigation(own_page).on_new_window(|_, _| NewWindowResponse::Deny)
            .build().map_err(|e| e.to_string())?;
        perflw_engine::times::mark("window made");
        system::settle(&window, self.clone());
        Ok(())
    }
}
fn color(hex: &str) -> tauri::window::Color { let n = u32::from_str_radix(hex.trim_start_matches('#'), 16).unwrap_or(0x131313); tauri::window::Color((n >> 16) as u8, (n >> 8) as u8, n as u8, 255) }

pub struct Shell(pub Arc<Shared>);
impl Host for Shell {
    fn window(&self) -> bool { true }
    fn now(&self, what: &str, args: &str) -> Result<String, String> {
        let a: Value = serde_json::from_str(args).unwrap_or_default(); let s = &self.0; let text = a.as_str().unwrap_or("");
        let nothing = Ok("null".to_string()); let with = |f: &dyn Fn(&WebviewWindow) -> tauri::Result<()>| { if let Some(w) = s.window() { let _ = f(&w); } };
        match what {
            "send" => { s.news(a[0].as_str().unwrap_or(""), a[1].as_str().unwrap_or("[]")); nothing }
            "packaged" => Ok((!HOOKS).to_string()),
            "version" => Ok(json!(env!("CARGO_PKG_VERSION")).to_string()),
            "path" => { let p = match text { "userData" => s.folder().join("data"), "appData" => s.folder(), "temp" => std::env::temp_dir(), _ => return Err(format!("Failed to get '{text}' path")) }; Ok(json!(p.to_string_lossy()).to_string()) }
            "path-set" => { if a[0] == "userData" { *s.data.lock().unwrap() = a[1].as_str().map(PathBuf::from); } nothing }
            "lock" => Ok(s.first(text).to_string()),
            "relaunch" => { s.relaunch.store(true, SeqCst); nothing }
            "window" => match s.ahead.lock().unwrap().take() {
                // The one that was begun early, if it is the one that is asked for.
                Some((o, begun)) if o == a => begun.join().map_err(|_| "The window could not be made.".to_string())?.map(|_| "null".into()),
                Some((_, begun)) => { let _ = begun.join(); with(&|w| w.destroy()); while s.window().is_some() { std::thread::sleep(Duration::from_millis(5)); } s.make_window(&a).map(|_| "null".into()) }
                None => s.make_window(&a).map(|_| "null".into()),
            },
            "reload" => { with(&|w| w.reload()); nothing }
            "mute" => { with(&|w| { system::mute(w, a == true); Ok(()) }); nothing }
            "is" => { let w = s.window(); Ok(w.map(|w| if text == "minimized" { w.is_minimized() } else { w.is_maximized() }.unwrap_or(false)).unwrap_or(false).to_string()) }
            "do" => {
                with(&|w| match text {
                    "restore" => w.unminimize(), "show" => { perflw_engine::times::mark("shown"); w.show()?; w.set_focus() } "show-behind" => w.show(), "focus" => w.set_focus(), "minimize" => w.minimize(), "maximize" => w.maximize(), "unmaximize" => w.unmaximize(),
                    "close" => w.destroy(), _ => Ok(()),
                });
                nothing
            }
            "color" => { with(&|w| w.set_background_color(Some(color(text)))); nothing }
            "no-mouse" => { with(&|w| w.set_ignore_cursor_events(a == true)); nothing }
            "focusable" => { with(&|w| w.set_focusable(a == true)); nothing }
            "copy" => { arboard::Clipboard::new().and_then(|mut c| c.set_text(text.to_string())).map_err(|e| e.to_string())?; nothing }
            "error-box" => { system::error_box(a[0].as_str().unwrap_or(""), a[1].as_str().unwrap_or("")); nothing }
            _ => Err(format!("'{what}' is not known here.")),
        }
    }
    fn later(&self, what: &str, args: &str, bytes: Option<Vec<u8>>, reply: Later) {
        let a: Value = serde_json::from_str(args).unwrap_or_default(); let s = self.0.clone(); let what = what.to_string();
        if what == "pdf" { s.pdf(a, bytes, reply); return; }
        std::thread::spawn(move || reply(match what.as_str() {
            "open-dialog" => {
                let mut d = rfd::FileDialog::new().set_title(a["title"].as_str().unwrap_or(""));
                if let Some(w) = s.window() { d = d.set_parent(&w); }
                for f in a["filters"].as_array().into_iter().flatten() { let list: Vec<&str> = f["extensions"].as_array().into_iter().flatten().filter_map(Value::as_str).collect(); d = d.add_filter(f["name"].as_str().unwrap_or(""), &list); }
                let got = if a["folder"] == true { d.pick_folder() } else { d.pick_file() };
                Ok((json!(got.map(|p| p.to_string_lossy().into_owned())).to_string(), None))
            }
            "message" => Ok((system::message(s.window().as_ref(), &a).to_string(), None)),
            "open-path" | "open-link" => system::open(a.as_str().unwrap_or("")).map(|_| ("null".into(), None)),
            _ => Err(format!("'{what}' is not known here.")),
        }));
    }
}

/// For the checks: the files on the disk, behind one that loads theirs first.
pub struct WithFirst { pub main: PathBuf, pub first: Vec<String>, pub then: PathBuf }
impl Sources for WithFirst {
    fn read(&self, path: &str) -> Option<String> {
        if std::path::Path::new(path) != self.main { return Disk.read(path); }
        Some(self.first.iter().cloned().chain([self.then.to_string_lossy().into_owned()]).map(|f| format!("require({});\n", json!(f))).collect())
    }
}
