//! The window of Perflw. The rules run in perflw-engine on a thread of their own; the pages are inside this program. A page can do one
//! thing here: ask (`ask`). What it asks goes to the rules, as it did in Electron.
#![cfg_attr(windows, windows_subsystem = "windows")]
mod host;
mod system;

use host::{Shared, Shell};
use perflw_engine::{Msg, Setup, Sources};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{Manager, RunEvent, WebviewWindow, WindowEvent};

/// The rules, carried in the program: compiled when it was built (build.rs). Their paths begin with a folder that does not exist.
struct Carried { root: PathBuf, files: HashMap<&'static str, (bool, &'static [u8])> }
impl Carried {
    fn new(root: &Path) -> Self {
        let mut all: &'static [u8] = include_bytes!(concat!(env!("OUT_DIR"), "/rules.code")); let mut files = HashMap::new();
        fn next(all: &mut &'static [u8]) -> &'static [u8] { let size = u32::from_le_bytes(all[..4].try_into().unwrap()) as usize; let (one, rest) = all[4..].split_at(size); *all = rest; one }
        while !all.is_empty() { let name = std::str::from_utf8(next(&mut all)).expect("a name"); let code = next(&mut all) == b"code"; files.insert(name, (code, next(&mut all))); }
        Carried { root: root.into(), files }
    }
    fn file(&self, path: &str) -> Option<(bool, &'static [u8])> {
        if path.starts_with("perflw:") { return self.files.get(path).copied(); }
        self.files.get(Path::new(path).strip_prefix(&self.root).ok()?.to_string_lossy().replace('\\', "/").as_str()).copied()
    }
}
impl Sources for Carried {
    fn read(&self, path: &str) -> Option<String> { self.file(path).map(|(code, text)| if code { String::new() } else { String::from_utf8_lossy(text).into_owned() }) }
    fn code(&self, path: &str) -> Option<&'static [u8]> { self.file(path).filter(|f| f.0).map(|f| f.1) }
}

fn part(all: &[u8], at: usize) -> Option<(&[u8], usize)> {
    let size = u32::from_le_bytes(all.get(at..at + 4)?.try_into().ok()?) as usize;
    let end = (at + 4).checked_add(size)?;
    Some((all.get(at + 4..end)?, end))
}
fn joined(text: &str, block: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(4 + text.len() + block.len());
    out.extend_from_slice(&(text.len() as u32).to_le_bytes()); out.extend_from_slice(text.as_bytes()); out.extend_from_slice(block); out
}
/// `[length][key][length][channel][length][JSON][bytes]` → `[length][JSON][bytes]`
#[tauri::command]
async fn ask(window: WebviewWindow, shell: tauri::State<'_, Arc<Shared>>, request: Request<'_>) -> Result<Response, String> {
    // Only the app's own page. The key below is known to its bridge alone: on Windows a frame has Tauri's functions too.
    if window.label() != "main" || !window.url().map(|u| host::own_page(&u)).unwrap_or(false) { return Err("Unauthorized request.".into()); }
    let all = match request.body() {
        InvokeBody::Raw(b) => std::borrow::Cow::Borrowed(b.as_slice()),
        InvokeBody::Json(v) => std::borrow::Cow::Owned(v.as_array().ok_or("That request is not valid.")?.iter().map(|n| n.as_u64().unwrap_or(0) as u8).collect()),
    };
    let read = || { let (key, at) = part(&all, 0)?; if key != shell.key.as_bytes() { return None; } let (channel, at) = part(&all, at)?; let (args, at) = part(&all, at)?; Some((String::from_utf8(channel.to_vec()).ok()?, String::from_utf8(args.to_vec()).ok()?, all[at..].to_vec())) };
    let (channel, args, bytes) = read().ok_or("That request is not valid.")?;
    let shared = shell.inner().clone();
    if channel.starts_with("page:") { let (text, block) = shared.page_says(&channel, &args, bytes); return Ok(Response::new(joined(&text, &block))); }
    if channel.starts_with("scheme:") { return Err("Unauthorized request.".into()); }
    let (tx, rx) = tokio::sync::oneshot::channel();
    shared.tell(Msg::Ask { channel, args, bytes, reply: Box::new(move |text, block| { let _ = tx.send((text, block)); }) });
    let (text, block) = rx.await.map_err(|_| "Perflw is closing.".to_string())?;
    Ok(Response::new(joined(&text, &block)))
}

fn main() {
    // A skill script: this program stands in for Node (engine/js/node.js, process.execPath).
    if std::env::var("ELECTRON_RUN_AS_NODE").is_ok_and(|v| v == "1") {
        let args: Vec<String> = std::env::args().collect();
        let Some(file) = args.get(1).cloned() else { std::process::exit(9) };
        std::process::exit(perflw_engine::run_script(&file, args, false));
    }
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let Some(old) = args.iter().find_map(|a| a.strip_prefix("--after=")).and_then(|p| p.parse().ok()) { system::wait_for(old, 20000); }

    let hooks = cfg!(feature = "test-hooks");
    perflw_engine::times::begin(hooks);
    let root = std::env::temp_dir().join("perflw-app"); // never made: the names of files that are inside this program
    let cwd = std::env::current_dir().unwrap_or_default();
    // For the checks, `.` means the files on the disk, and `-r file` a file that is loaded first, as with Electron.
    let from_disk = hooks && args.iter().any(|a| a == ".");
    let (main, sources): (PathBuf, Arc<dyn Sources>) = if from_disk {
        let first: Vec<String> = args.iter().zip(args.iter().skip(1)).filter(|(a, _)| *a == "-r").map(|(_, f)| cwd.join(f).to_string_lossy().into_owned()).collect();
        (cwd.join("perflw-check.js"), Arc::new(host::WithFirst { main: cwd.join("perflw-check.js"), first, then: cwd.join("src").join("main.js") }))
    } else { (root.join("src").join("main.js"), Arc::new(Carried::new(&root))) };

    let shared = Arc::new(Shared::new(args.clone()));
    let mut builder = tauri::Builder::default().manage(shared.clone()).invoke_handler(tauri::generate_handler![ask]);
    for scheme in ["perflw-image", "perflw-sandbox"] {
        let shared = shared.clone();
        builder = builder.register_asynchronous_uri_scheme_protocol(scheme, move |_ctx, request, responder| {
            let url = request.uri().to_string().replacen("://localhost/", "://", 1);
            shared.tell(Msg::Ask { channel: format!("scheme:{scheme}"), args: url, bytes: Vec::new(), reply: Box::new(move |head, body| {
                let head: serde_json::Value = serde_json::from_str(&head).unwrap_or_default();
                let mut answer = tauri::http::Response::builder().status(head["status"].as_u64().unwrap_or(404) as u16);
                for pair in head["headers"].as_array().into_iter().flatten() { if let (Some(k), Some(v)) = (pair[0].as_str(), pair[1].as_str()) { answer = answer.header(k, v); } }
                responder.respond(answer.body(body).unwrap_or_default());
            }) });
        });
    }
    perflw_engine::times::mark("building");
    let app = builder.setup(move |app| {
        perflw_engine::times::mark("set up");
        shared.set_app(app.handle().clone());
        shared.begin();
        let setup = Setup {
            main: main.to_string_lossy().into_owned(), argv: vec![], sources, host: Arc::new(Shell(shared.clone())), checks: hooks, worker: false, stay: true, parent: None,
        };
        let (tx, thread) = perflw_engine::start(setup);
        shared.set_rules(tx);
        let handle = app.handle().clone();
        std::thread::spawn(move || { let code = thread.join().unwrap_or(70); shared.ended(); handle.exit(code); });
        Ok(())
    }).build(tauri::generate_context!()).expect("a window");
    app.run(|app, event| {
        let shared = app.state::<Arc<Shared>>();
        match event {
            RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(), // the rules say when: they close the databases first
            RunEvent::WindowEvent { event: WindowEvent::CloseRequested { api, .. }, .. } => { api.prevent_close(); shared.close_asked(); }
            RunEvent::WindowEvent { event: WindowEvent::Resized(_), .. } => shared.sized(),
            RunEvent::WindowEvent { event: WindowEvent::Focused(yes), .. } => shared.front(yes),
            _ => {}
        }
    });
}
