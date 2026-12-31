//! Runs the rules of Perflw (the same `src/*.js` the Electron app has) on a thread of its own, and gives them everything they need
//! from the computer: SQLite, files, encryption, pictures, other programs and the local AI. All of that is Rust; the rules have no
//! other way out. The window never waits for this thread.
pub mod db;
pub mod fail;
pub mod files;
pub mod net;
pub mod pictures;
pub mod process;
pub mod secrets;
mod native;

use rquickjs::{context::EvalOptions, Context, Ctx, Function, Runtime, TypedArray, Value};
use std::cell::{Cell, RefCell};
use std::collections::{BTreeSet, HashMap};
use std::rc::Rc;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// For the checks: when things happened, in ms since the program began (PERFLW_TEST_TIMES, only in a build for checks).
pub mod times {
    use std::{sync::OnceLock, time::Instant};
    static BEGUN: OnceLock<Option<Instant>> = OnceLock::new();
    pub fn begin(checks: bool) { let _ = BEGUN.set((checks && std::env::var_os("PERFLW_TEST_TIMES").is_some()).then(Instant::now)); }
    pub fn on() -> bool { matches!(BEGUN.get(), Some(Some(_))) }
    pub fn mark(what: &str) { if let Some(Some(t)) = BEGUN.get() { eprintln!("time {:.0} {what}", t.elapsed().as_secs_f64() * 1000.0); } }
}

pub type Reply = Box<dyn FnOnce(String, Vec<u8>) + Send>;
/// Something that happened outside, for the rules to look at.
pub enum Msg {
    /// A page asks: channel, arguments and the bytes in them (codec.js), and where the answer goes.
    Ask { channel: String, args: String, bytes: Vec<u8>, reply: Reply },
    /// News about work that was started: `kind` says what, `last` that nothing more comes.
    News { id: u32, kind: &'static str, text: String, bytes: Option<Vec<u8>>, last: bool },
    /// Something for `__perflwSignal(name, text)`, such as the window being closed.
    Signal { name: String, text: String },
    Stop,
}
/// What the window side offers. Without a window (checks, workers) nothing is there.
pub trait Host: Send + Sync {
    fn window(&self) -> bool { false }
    fn now(&self, _what: &str, _args: &str) -> Result<String, String> { Err("There is no window.".into()) }
    fn later(&self, _what: &str, _args: &str, _bytes: Option<Vec<u8>>, reply: Box<dyn FnOnce(Result<(String, Option<Vec<u8>>), String>) + Send>) { reply(Err("There is no window.".into())) }
}
pub struct NoHost;
impl Host for NoHost {}

/// Where the source of the rules comes from.
pub trait Sources: Send + Sync {
    fn read(&self, path: &str) -> Option<String>;
    /// The same file, compiled when the app was built (app/build.rs), so that nothing is compiled at a start. Never read from the disk.
    fn code(&self, _path: &str) -> Option<&'static [u8]> { None }
}
pub struct Disk;
impl Sources for Disk { fn read(&self, path: &str) -> Option<String> { std::fs::read_to_string(path).ok() } }

#[derive(Clone)]
pub struct Setup {
    pub main: String,
    pub argv: Vec<String>,
    pub sources: Arc<dyn Sources>,
    pub host: Arc<dyn Host>,
    /// Checks may set things by environment (PERFLW_TEST_…). Never in a build that people get.
    pub checks: bool,
    pub worker: bool,
    /// Goes on until told to stop, even with nothing to do.
    pub stay: bool,
    pub parent: Option<(u32, Sender<Msg>)>,
}

pub(crate) struct Inside {
    pub setup: Setup,
    pub tx: Sender<Msg>,
    pub timers: RefCell<BTreeSet<(Instant, u32)>>,
    pub due: RefCell<HashMap<u32, Instant>>,
    pub idle: RefCell<std::collections::HashSet<u32>>,
    pub busy: RefCell<HashMap<u32, bool>>, // work that was started → does it keep the program alive
    pub stops: RefCell<HashMap<u32, Box<dyn Fn()>>>,
    pub workers: RefCell<HashMap<u32, Sender<Msg>>>,
    pub replies: RefCell<HashMap<u32, Reply>>,
    pub next: Cell<u32>,
    pub exit: Cell<Option<i32>>,
    pub db: db::Databases,
}
impl Inside {
    pub fn id(&self) -> u32 { self.next.set(self.next.get() + 1); self.next.get() }
    fn alive(&self) -> bool {
        let idle = self.idle.borrow();
        self.busy.borrow().values().any(|keeps| *keeps) || self.due.borrow().keys().any(|id| !idle.contains(id))
    }
}

const BOOT: &[(&str, &str)] = &[
    ("perflw:codec", include_str!("../js/codec.js")),
    ("perflw:path", include_str!("../js/path.js")),
    ("perflw:base", include_str!("../js/base.js")),
    ("perflw:node", include_str!("../js/node.js")),
    ("perflw:electron", include_str!("../js/electron.js")),
    ("perflw:checks", include_str!("../js/checks.js")),
    ("perflw:wrap", include_str!("../js/wrap.js")),
    ("perflw:start", include_str!("../js/start.js")),
];

/// Runs what `app/build.rs` compiled, with this same version of the engine.
pub(crate) fn run_code<'js>(ctx: &Ctx<'js>, code: &'static [u8]) -> rquickjs::Result<Value<'js>> {
    use rquickjs::qjs;
    // SAFETY: the bytes are part of this program and come from the same engine; both calls give a value that this code owns, or an exception.
    unsafe {
        let raw = ctx.as_raw().as_ptr();
        let made = qjs::JS_ReadObject(raw, code.as_ptr(), code.len() as _, qjs::JS_READ_OBJ_BYTECODE as i32);
        let out = if qjs::JS_IsException(made) { made } else { qjs::JS_EvalFunction(raw, made) };
        if qjs::JS_IsException(out) { Err(rquickjs::Error::Exception) } else { Ok(Value::from_raw(ctx.clone(), out)) }
    }
}

fn told(ctx: &Ctx, what: &str) {
    let thrown = ctx.catch();
    let text = thrown.as_exception().map(|e| format!("{}\n{}", e.message().unwrap_or_default(), e.stack().unwrap_or_default()))
        .unwrap_or_else(|| ctx.json_stringify(thrown).ok().flatten().and_then(|s| s.to_string().ok()).unwrap_or_default());
    eprintln!("{what}: {text}");
}
fn call<'js>(ctx: &Ctx<'js>, name: &str, run: impl FnOnce(Function<'js>) -> rquickjs::Result<()>) {
    if let Ok(f) = ctx.globals().get::<_, Function>(name) { if run(f).is_err() { told(ctx, name); } }
    drain(ctx);
}
fn drain(ctx: &Ctx) {
    // A job that throws is told through the page of rules (unhandledRejection); the ones behind it still run.
    for _ in 0..1000 { if ctx.drain_jobs().is_ok() { break; } let _ = ctx.catch(); }
    if let Ok(f) = ctx.globals().get::<_, Function>("__perflwLoose") { let _ = f.call::<_, ()>(()); }
}

/// Runs until there is nothing left to do, or until told to stop. Gives the exit code.
pub fn run(setup: Setup, tx: Sender<Msg>, rx: Receiver<Msg>) -> i32 {
    let runtime = Runtime::new().expect("a runtime");
    runtime.set_max_stack_size(24 * 1024 * 1024);
    runtime.set_gc_threshold(8 * 1024 * 1024);
    runtime.set_host_promise_rejection_tracker(Some(Box::new(|ctx: Ctx, promise: Value, reason: Value, handled: bool| {
        if let Ok(f) = ctx.globals().get::<_, Function>("__perflwReject") { let _ = f.call::<_, ()>((promise, reason, handled)); }
    })));
    let context = Context::full(&runtime).expect("a context");
    let stay = setup.stay;
    let inside = Rc::new(Inside {
        setup, tx, timers: Default::default(), due: Default::default(), idle: Default::default(), busy: Default::default(), stops: Default::default(),
        workers: Default::default(), replies: Default::default(), next: Cell::new(0), exit: Cell::new(None), db: Default::default(),
    });
    let mut code = 0;
    context.with(|ctx| {
        if native::install(&ctx, inside.clone()).is_err() { told(&ctx, "start"); code = 1; return; }
        times::mark("runtime");
        for (name, source) in BOOT {
            let mut options = EvalOptions::default();
            options.strict = true;
            options.filename = Some((*name).into());
            let ran = match inside.setup.sources.code(name) { Some(code) => run_code(&ctx, code), None => ctx.eval_with_options::<Value, _>(*source, options) };
            if ran.is_err() { told(&ctx, name); code = 1; return; }
            times::mark(name);
        }
        drain(&ctx);
    });
    times::mark("rules ready");
    while code == 0 {
        if let Some(asked) = inside.exit.get() { code = asked; break; }
        if !stay && !inside.alive() {
            let more = context.with(|ctx| { call(&ctx, "__perflwIdle", |f| f.call::<_, ()>(())); inside.alive() || inside.exit.get().is_some() });
            if !more { break; }
            continue;
        }
        let first = inside.timers.borrow().iter().next().copied();
        let news = match first {
            Some((at, _)) => match rx.recv_timeout(at.saturating_duration_since(Instant::now())) {
                Ok(m) => Some(m), Err(RecvTimeoutError::Timeout) => None, Err(_) => break,
            },
            None => match rx.recv_timeout(Duration::from_secs(3600)) { Ok(m) => Some(m), Err(RecvTimeoutError::Timeout) => None, Err(_) => break },
        };
        match news {
            Some(Msg::Stop) => break,
            Some(m) => context.with(|ctx| hear(&ctx, &inside, m)),
            None => {
                let now = Instant::now();
                loop {
                    let next = inside.timers.borrow().iter().next().copied().filter(|t| t.0 <= now);
                    let Some((at, id)) = next else { break };
                    inside.timers.borrow_mut().remove(&(at, id));
                    inside.due.borrow_mut().remove(&id);
                    context.with(|ctx| call(&ctx, "__perflwTimer", |f| f.call((id,))));
                    if inside.exit.get().is_some() { break; }
                }
            }
        }
    }
    for (_, stop) in inside.stops.borrow().iter() { stop(); }
    for (_, worker) in inside.workers.borrow().iter() { let _ = worker.send(Msg::Stop); }
    context.with(|ctx| { let _ = ctx.globals().remove("__native"); });
    inside.db.close_all();
    inside.exit.get().unwrap_or(code)
}
fn hear(ctx: &Ctx, inside: &Rc<Inside>, m: Msg) {
    match m {
        Msg::Ask { channel, args, bytes, reply } => {
            let id = inside.id();
            inside.replies.borrow_mut().insert(id, reply);
            call(ctx, "__perflwAsk", |f| f.call((id, channel, args, TypedArray::<u8>::new(ctx.clone(), bytes)?)));
        }
        Msg::News { id, kind, text, bytes, last } => {
            if last { inside.busy.borrow_mut().remove(&id); inside.stops.borrow_mut().remove(&id); inside.workers.borrow_mut().remove(&id); }
            call(ctx, "__perflwNews", |f| {
                let bytes = match bytes { Some(b) => Some(TypedArray::<u8>::new(ctx.clone(), b)?), None => None };
                f.call((id, kind, text, bytes, last))
            });
        }
        Msg::Signal { name, text } => call(ctx, "__perflwSignal", |f| f.call((name, text))),
        Msg::Stop => {}
    }
}
/// On a thread of its own, with room for deep recursion.
pub fn start(setup: Setup) -> (Sender<Msg>, std::thread::JoinHandle<i32>) {
    let (tx, rx) = std::sync::mpsc::channel();
    let mine = tx.clone();
    let handle = std::thread::Builder::new().name("perflw-rules".into()).stack_size(32 * 1024 * 1024).spawn(move || run(setup, mine, rx)).expect("a thread");
    (tx, handle)
}
/// Runs one script file the way `node file.js` would: skill scripts, and the checks of the project.
pub fn run_script(file: &str, argv: Vec<String>, checks: bool) -> i32 {
    let (_tx, handle) = start(Setup { main: file.into(), argv, sources: Arc::new(Disk), host: Arc::new(NoHost), checks, worker: false, stay: false, parent: None });
    handle.join().unwrap_or(70)
}
