//! `__native`: every door from the rules to the computer, in one place.
use crate::db::Cell as DbCell;
use crate::fail::Fail;
use crate::{files, net, pictures, process, secrets, Inside, Msg, Setup};
use base64::Engine as _;
use rquickjs::{context::EvalOptions, function::Opt, Array, BigInt, Ctx, Error, Exception, Function, IntoJs, Object, Result, TypedArray, Value};
use sha2::Digest;
use std::rc::Rc;
use std::sync::{atomic::{AtomicBool, Ordering}, Arc};
use std::time::{Duration, Instant};

fn throw(ctx: &Ctx, f: Fail) -> Error {
    match Exception::from_message(ctx.clone(), &f.message) {
        Ok(e) => { let _ = e.as_object().set("code", f.code); ctx.throw(e.into_value()) }
        Err(e) => e,
    }
}
trait Js<T> { fn js(self, ctx: &Ctx) -> Result<T>; }
impl<T> Js<T> for crate::fail::Res<T> { fn js(self, ctx: &Ctx) -> Result<T> { self.map_err(|f| throw(ctx, f)) } }

fn bytes<'js>(ctx: &Ctx<'js>, v: &TypedArray<'js, u8>) -> Result<Vec<u8>> { unsafe { v.as_bytes() }.map(<[u8]>::to_vec).ok_or_else(|| throw(ctx, Fail::new("ERR_INVALID_STATE", "The buffer is detached."))) }
/// Text or bytes, as bytes.
fn data<'js>(ctx: &Ctx<'js>, v: &Value<'js>) -> Result<Vec<u8>> {
    if let Some(s) = v.as_string() { return Ok(s.to_string()?.into_bytes()); }
    bytes(ctx, &TypedArray::<u8>::from_value(v.clone())?)
}
const SAFE: i64 = 9_007_199_254_740_991;
fn cell<'js>(ctx: &Ctx<'js>, v: Value<'js>, at: i32) -> Result<DbCell> {
    if v.is_null() { return Ok(DbCell::Null); }
    if let Some(n) = v.as_int() { return Ok(DbCell::Int(n as i64)); }
    if let Some(n) = v.as_float() {
        return Ok(if n.fract() == 0.0 && n.abs() <= SAFE as f64 && !(n == 0.0 && n.is_sign_negative()) { DbCell::Int(n as i64) } else { DbCell::Real(n) });
    }
    if let Some(s) = v.as_string() { return Ok(DbCell::Text(s.to_string()?)); }
    if let Some(b) = v.as_big_int() { return Ok(DbCell::Int(b.clone().to_i64()?)); }
    if v.is_object() { if let Ok(b) = TypedArray::<u8>::from_value(v) { return Ok(DbCell::Blob(bytes(ctx, &b)?)); } }
    Err(throw(ctx, Fail::new("ERR_INVALID_ARG_TYPE", format!("Provided value cannot be bound to SQLite parameter {at}."))))
}
fn value<'js>(ctx: &Ctx<'js>, c: DbCell, big: bool) -> Result<Value<'js>> {
    Ok(match c {
        DbCell::Null => Value::new_null(ctx.clone()),
        DbCell::Int(n) if big => BigInt::from_i64(ctx.clone(), n)?.into_value(),
        DbCell::Int(n) if n.abs() > SAFE => return Err(throw(ctx, Fail::new("ERR_OUT_OF_RANGE", format!("Value is too large to be represented as a JavaScript number: {n}")))),
        DbCell::Int(n) => Value::new_number(ctx.clone(), n as f64),
        DbCell::Real(n) => Value::new_number(ctx.clone(), n),
        DbCell::Text(s) => s.into_js(ctx)?,
        DbCell::Blob(b) => TypedArray::<u8>::new(ctx.clone(), b)?.into_value(),
    })
}
fn bound<'js>(ctx: &Ctx<'js>, x: &Inside, sid: u32, named: Option<Object<'js>>, list: Array<'js>) -> Result<()> {
    x.db.reset(sid).js(ctx)?;
    if let Some(named) = named {
        for entry in named.props::<String, Value>() {
            let (name, v) = entry?;
            let at = x.db.slot(sid, &name).js(ctx)?;
            if at == 0 { return Err(throw(ctx, Fail::new("ERR_INVALID_STATE", format!("Unknown named parameter '{name}'")))); }
            x.db.bind(sid, at, &cell(ctx, v, at)?).js(ctx)?;
        }
    }
    let slots = x.db.open_slots(sid).js(ctx)?;
    for (i, v) in list.iter::<Value>().enumerate() {
        let Some(at) = slots.get(i) else { return Err(throw(ctx, Fail::new("ERR_SQLITE_ERROR", "column index out of range"))) };
        x.db.bind(sid, *at, &cell(ctx, v?, *at)?).js(ctx)?;
    }
    Ok(())
}
fn strings(v: &serde_json::Value) -> Vec<String> { v.as_array().map(|a| a.iter().map(|s| s.as_str().unwrap_or("").to_owned()).collect()).unwrap_or_default() }
fn pairs(v: &serde_json::Value) -> Vec<(String, String)> { v.as_object().map(|o| o.iter().map(|(k, v)| (k.clone(), v.as_str().unwrap_or("").to_owned())).collect()).unwrap_or_default() }

pub fn install<'js>(ctx: &Ctx<'js>, x: Rc<Inside>) -> Result<()> {
    let n = Object::new(ctx.clone())?;
    macro_rules! door { ($name:literal, $f:expr) => { n.set($name, Function::new(ctx.clone(), $f)?.with_name($name)?)?; }; }

    // ── the program itself
    n.set("platform", if cfg!(windows) { "win32" } else if cfg!(target_os = "macos") { "darwin" } else { "linux" })?;
    n.set("arch", if cfg!(target_arch = "aarch64") { "arm64" } else { "x64" })?;
    n.set("pid", std::process::id())?;
    n.set("main", x.setup.main.clone())?;
    n.set("argv", x.setup.argv.clone())?;
    n.set("checks", x.setup.checks)?; n.set("times", crate::times::on())?; door!("mark", |what: String| crate::times::mark(&what));
    n.set("stay", x.setup.stay && !x.setup.worker)?;
    n.set("inWorker", x.setup.worker)?;
    n.set("window", x.setup.host.window())?;
    n.set("exe", std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default())?;
    n.set("cwd", std::env::current_dir().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default())?;
    n.set("temp", std::env::temp_dir().to_string_lossy().into_owned())?;
    let env = Object::new(ctx.clone())?;
    for (k, v) in std::env::vars_os() { env.set(k.to_string_lossy().into_owned(), v.to_string_lossy().into_owned())?; }
    n.set("env", env)?;
    door!("log", |level: i32, text: String| if level > 0 { eprintln!("{text}") } else { println!("{text}") });
    let begun = Instant::now();
    door!("clock", move || begun.elapsed().as_secs_f64() * 1000.0);
    { let x = x.clone(); door!("exit", move |code: i32| x.exit.set(Some(code))); }
    door!("sleep", |ms: f64| std::thread::sleep(Duration::from_millis(ms.clamp(0.0, 60000.0) as u64)));
    door!("memory", || { let (free, total) = process::free_memory(); vec![free, total] });
    { let x = x.clone(); door!("source", move |path: String| x.setup.sources.read(&path)); }
    { let x = x.clone(); door!("code", move |ctx: Ctx<'js>, path: String| -> Result<Option<Value<'js>>> { x.setup.sources.code(&path).map(|c| crate::run_code(&ctx, c)).transpose() }); }
    door!("compile", |ctx: Ctx<'js>, source: String, name: String| -> Result<Value<'js>> {
        let mut options = EvalOptions::default(); options.strict = false; options.filename = Some(name);
        let begun = std::time::Instant::now(); let size = source.len(); let file = options.filename.clone().unwrap_or_default();
        let out = ctx.eval_with_options(source, options);
        if crate::times::on() { eprintln!("compiled {:.2} ms {size} {file}", begun.elapsed().as_secs_f64() * 1000.0); }
        out
    });

    // ── time
    { let x = x.clone(); door!("timer", move |id: u32, ms: f64| {
        let at = Instant::now() + Duration::from_micros((ms.clamp(0.0, 2147483647.0) * 1000.0) as u64);
        x.timers.borrow_mut().insert((at, id)); x.due.borrow_mut().insert(id, at); x.idle.borrow_mut().remove(&id);
    }); }
    { let x = x.clone(); door!("clear", move |id: u32| { if let Some(at) = x.due.borrow_mut().remove(&id) { x.timers.borrow_mut().remove(&(at, id)); } x.idle.borrow_mut().remove(&id); }); }
    { let x = x.clone(); door!("keep", move |id: u32, keeps: bool| { if let Some(k) = x.busy.borrow_mut().get_mut(&id) { *k = keeps; } if keeps { x.idle.borrow_mut().remove(&id); } else if x.due.borrow().contains_key(&id) { x.idle.borrow_mut().insert(id); } }); }
    { let x = x.clone(); door!("id", move || x.id()); }

    // ── files
    door!("read", |ctx: Ctx<'js>, path: String| -> Result<TypedArray<'js, u8>> { let b = files::read(&path).js(&ctx)?; TypedArray::new(ctx, b) });
    door!("readText", |ctx: Ctx, path: String| -> Result<String> { Ok(String::from_utf8_lossy(&files::read(&path).js(&ctx)?).into_owned()) });
    door!("write", |ctx: Ctx<'js>, path: String, v: Value<'js>, flag: String, mode: u32| -> Result<()> { let b = data(&ctx, &v)?; files::write(&path, &b, &flag, mode).js(&ctx) });
    door!("stat", |ctx: Ctx<'js>, path: String, follow: bool| -> Result<Object<'js>> {
        let s = files::stat(&path, follow).js(&ctx)?; let o = Object::new(ctx)?;
        o.set("kind", s.kind)?; o.set("size", s.size)?; o.set("mtimeMs", s.mtime)?; o.set("mode", s.mode)?; Ok(o)
    });
    door!("exists", |path: String| files::exists(&path));
    door!("mkdir", |ctx: Ctx, path: String, recursive: bool, mode: u32| files::mkdir(&path, recursive, mode).js(&ctx));
    door!("list", |ctx: Ctx, path: String| -> Result<Vec<Vec<String>>> { Ok(files::list(&path).js(&ctx)?.into_iter().map(|(a, b)| vec![a, b.to_owned()]).collect()) });
    door!("unlink", |ctx: Ctx, path: String| files::unlink(&path).js(&ctx));
    door!("rmdir", |ctx: Ctx, path: String| files::rmdir(&path).js(&ctx));
    door!("rm", |ctx: Ctx, path: String, recursive: bool, force: bool| files::rm(&path, recursive, force).js(&ctx));
    door!("rename", |ctx: Ctx, a: String, b: String| files::rename(&a, &b).js(&ctx));
    door!("copyFile", |ctx: Ctx, a: String, b: String, exclusive: bool| files::copy_file(&a, &b, exclusive).js(&ctx));
    door!("realPath", |ctx: Ctx, a: String| files::real_path(&a).js(&ctx));

    // ── text and numbers
    door!("utf8", |ctx: Ctx<'js>, text: String| TypedArray::<u8>::new(ctx, text.into_bytes()));
    door!("utf8Length", |text: String| text.len() as f64);
    door!("text", |ctx: Ctx<'js>, v: TypedArray<'js, u8>| -> Result<String> { Ok(String::from_utf8_lossy(&bytes(&ctx, &v)?).into_owned()) });
    door!("isUtf8", |ctx: Ctx<'js>, v: TypedArray<'js, u8>| -> Result<bool> { Ok(std::str::from_utf8(&bytes(&ctx, &v)?).is_ok()) });
    door!("base64", |ctx: Ctx<'js>, v: TypedArray<'js, u8>, for_url: bool| -> Result<String> {
        let b = bytes(&ctx, &v)?; Ok(if for_url { base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b) } else { base64::engine::general_purpose::STANDARD.encode(b) })
    });
    door!("unbase64", |ctx: Ctx<'js>, text: String| -> Result<TypedArray<'js, u8>> {
        let mut clean: Vec<u8> = Vec::with_capacity(text.len());
        for b in text.bytes() { match b { b'=' => break, b'-' => clean.push(b'+'), b'_' => clean.push(b'/'), b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'+' | b'/' => clean.push(b), _ => {} } }
        if clean.len() % 4 == 1 { clean.pop(); }
        let engine = base64::engine::GeneralPurpose::new(&base64::alphabet::STANDARD, base64::engine::GeneralPurposeConfig::new().with_decode_padding_mode(base64::engine::DecodePaddingMode::RequireNone).with_decode_allow_trailing_bits(true));
        TypedArray::new(ctx, engine.decode(clean).unwrap_or_default())
    });
    {
        // Names are sorted as people read them ("apple" before "Banana"), as in Chromium.
        use icu_collator::{options::{CollatorOptions, Strength}, Collator};
        let make = |s| { let mut o = CollatorOptions::default(); o.strength = Some(s); Collator::try_new(icu_locale_core::locale!("en").into(), o).expect("sorting rules") };
        let (full, base) = (make(Strength::Tertiary), make(Strength::Primary));
        door!("compare", move |a: String, b: String, loose: bool| (if loose { &base } else { &full }).compare(&a, &b) as i32);
    }
    door!("url", |ctx: Ctx<'js>, text: String, base: Opt<Option<String>>| -> Result<Object<'js>> {
        let bad = |_| throw(&ctx, Fail::new("ERR_INVALID_URL", "Invalid URL"));
        let parsed = match base.0.flatten() { Some(b) => url::Url::parse(&b).and_then(|b| b.join(&text)), None => url::Url::parse(&text) }.map_err(bad)?;
        let o = Object::new(ctx.clone())?;
        o.set("href", parsed.as_str())?; o.set("protocol", format!("{}:", parsed.scheme()))?;
        o.set("hostname", parsed.host_str().unwrap_or(""))?; o.set("port", parsed.port().map(|p| p.to_string()).unwrap_or_default())?;
        o.set("pathname", parsed.path())?; o.set("search", parsed.query().filter(|q| !q.is_empty()).map(|q| format!("?{q}")).unwrap_or_default())?;
        o.set("hash", parsed.fragment().filter(|q| !q.is_empty()).map(|q| format!("#{q}")).unwrap_or_default())?;
        o.set("username", parsed.username())?; o.set("password", parsed.password().unwrap_or(""))?; o.set("origin", parsed.origin().ascii_serialization())?;
        o.set("query", url::form_urlencoded::parse(parsed.query().unwrap_or("").as_bytes()).map(|(a, b)| vec![a.into_owned(), b.into_owned()]).collect::<Vec<_>>())?;
        Ok(o)
    });

    // ── encryption
    door!("random", |ctx: Ctx<'js>, count: usize| -> Result<TypedArray<'js, u8>> { let mut b = vec![0; count]; getrandom::fill(&mut b).map_err(|_| throw(&ctx, Fail::new("ERR_CRYPTO", "No random numbers.")))?; TypedArray::new(ctx, b) });
    door!("sha256", |ctx: Ctx<'js>, v: Value<'js>| -> Result<TypedArray<'js, u8>> { let b = data(&ctx, &v)?; TypedArray::new(ctx, sha2::Sha256::digest(b).to_vec()) });
    door!("scrypt", |ctx: Ctx<'js>, password: Value<'js>, salt: Value<'js>, length: usize, cost: f64, r: u32, p: u32| -> Result<TypedArray<'js, u8>> {
        let (password, salt) = (data(&ctx, &password)?, data(&ctx, &salt)?);
        let bad = || throw(&ctx, Fail::new("ERR_CRYPTO_INVALID_SCRYPT_PARAMS", "Invalid scrypt params"));
        let params = scrypt::Params::new((cost.log2().round()) as u8, r, p, 32).map_err(|_| bad())?;
        let mut out = vec![0; length]; scrypt::scrypt(&password, &salt, &params, &mut out).map_err(|_| bad())?;
        TypedArray::new(ctx.clone(), out)
    });
    let plain = x.setup.checks;
    door!("secretsReady", move || secrets::available(plain));
    door!("encrypt", move |ctx: Ctx<'js>, text: String| -> Result<TypedArray<'js, u8>> { let b = secrets::encrypt(&text, plain).js(&ctx)?; TypedArray::new(ctx, b) });
    door!("decrypt", move |ctx: Ctx<'js>, v: TypedArray<'js, u8>| -> Result<String> { let b = bytes(&ctx, &v)?; secrets::decrypt(&b, plain).js(&ctx) });

    // ── packed files and pictures
    door!("inflate", |ctx: Ctx<'js>, v: TypedArray<'js, u8>, raw: bool, max: f64| -> Result<TypedArray<'js, u8>> {
        use std::io::Read;
        let b = bytes(&ctx, &v)?; let limit = if max > 0.0 { max as u64 } else { 1 << 31 }; let mut out = Vec::new();
        let done = if raw { flate2::read::DeflateDecoder::new(&b[..]).take(limit + 1).read_to_end(&mut out) } else { flate2::read::ZlibDecoder::new(&b[..]).take(limit + 1).read_to_end(&mut out) };
        if done.is_err() { return Err(throw(&ctx, Fail::new("Z_DATA_ERROR", "invalid compressed data"))); }
        if out.len() as u64 > limit { return Err(throw(&ctx, Fail::new("ERR_BUFFER_TOO_LARGE", format!("Cannot create a Buffer larger than {limit} bytes")))); }
        TypedArray::new(ctx, out)
    });
    door!("deflate", |ctx: Ctx<'js>, v: TypedArray<'js, u8>, raw: bool| -> Result<TypedArray<'js, u8>> {
        use std::io::Write; let b = bytes(&ctx, &v)?; let level = flate2::Compression::default();
        let out = if raw { let mut e = flate2::write::DeflateEncoder::new(Vec::new(), level); let _ = e.write_all(&b); e.finish() } else { let mut e = flate2::write::ZlibEncoder::new(Vec::new(), level); let _ = e.write_all(&b); e.finish() };
        TypedArray::new(ctx, out.unwrap_or_default())
    });
    door!("pictureSize", |ctx: Ctx<'js>, v: TypedArray<'js, u8>| -> Result<Vec<u32>> { let (w, h) = pictures::size(&bytes(&ctx, &v)?).js(&ctx)?; Ok(vec![w, h]) });
    door!("pictureResize", |ctx: Ctx<'js>, v: TypedArray<'js, u8>, w: u32, h: u32, kind: String, quality: u8, white: bool| -> Result<TypedArray<'js, u8>> { let b = pictures::resize(&bytes(&ctx, &v)?, w, h, &kind, quality, white).js(&ctx)?; TypedArray::new(ctx, b) });

    // ── databases
    { let x = x.clone(); door!("dbOpen", move |ctx: Ctx, path: String, read_only: bool, keys: bool| x.db.open(&path, read_only, keys).js(&ctx)); }
    { let x = x.clone(); door!("dbClose", move |ctx: Ctx, id: u32| x.db.close(id).js(&ctx)); }
    { let x = x.clone(); door!("dbBusy", move |ctx: Ctx, id: u32| x.db.in_transaction(id).js(&ctx)); }
    { let x = x.clone(); door!("dbExec", move |ctx: Ctx, id: u32, sql: String| x.db.exec(id, &sql).js(&ctx)); }
    { let x = x.clone(); door!("dbPrepare", move |ctx: Ctx, id: u32, sql: String| x.db.prepare(id, &sql).js(&ctx)); }
    { let x = x.clone(); door!("dbFinalize", move |sid: u32| x.db.finalize(sid)); }
    { let x = x.clone(); door!("dbNames", move |ctx: Ctx, sid: u32| x.db.names(sid).js(&ctx)); }
    { let x = x.clone(); door!("dbRun", move |ctx: Ctx<'js>, sid: u32, named: Option<Object<'js>>, list: Array<'js>| -> Result<Vec<f64>> {
        bound(&ctx, &x, sid, named, list)?;
        while x.db.step(sid).js(&ctx)?.is_some() {}
        let (changes, last) = x.db.changes(sid).js(&ctx)?; x.db.reset(sid).js(&ctx)?; Ok(vec![changes as f64, last as f64])
    }); }
    { let x = x.clone(); door!("dbRows", move |ctx: Ctx<'js>, sid: u32, named: Option<Object<'js>>, list: Array<'js>, one: bool, big: bool| -> Result<Array<'js>> {
        bound(&ctx, &x, sid, named, list)?;
        let names: Vec<rquickjs::Atom> = x.db.names(sid).js(&ctx)?.iter().map(|s| rquickjs::Atom::from_str(ctx.clone(), s)).collect::<Result<_>>()?;
        let rows = Array::new(ctx.clone())?; let mut at = 0;
        while let Some(row) = x.db.step(sid).js(&ctx)? {
            let o = Object::new(ctx.clone())?; o.set_prototype(None)?;
            for (name, c) in names.iter().zip(row) { o.set(name.clone(), value(&ctx, c, big)?)?; }
            rows.set(at, o)?; at += 1; if one { break; }
        }
        x.db.reset(sid).js(&ctx)?; Ok(rows)
    }); }

    // ── work that goes on beside the rules: started here, told in __perflwNews
    { let x = x.clone(); door!("fetch", move |ctx: Ctx<'js>, spec: String, body: Value<'js>| -> Result<u32> {
        let spec: serde_json::Value = serde_json::from_str(&spec).unwrap_or_default();
        let body = if body.is_null() || body.is_undefined() { None } else { Some(data(&ctx, &body)?) };
        let id = x.id(); let tx = x.tx.clone(); let stop = net::Stop::default();
        x.busy.borrow_mut().insert(id, true);
        { let stop = stop.clone(); x.stops.borrow_mut().insert(id, Box::new(move || stop.now())); }
        std::thread::spawn(move || {
            let headers = pairs(&spec["headers"]); let say = |kind, text, bytes, last| { let _ = tx.send(Msg::News { id, kind, text, bytes, last }); };
            let done = net::request(spec["url"].as_str().unwrap_or(""), spec["method"].as_str().unwrap_or("GET"), &headers, body.as_deref(), &stop, |part| match part {
                net::Part::Head { status, reason, headers } => say("head", serde_json::json!({ "status": status, "reason": reason, "headers": headers }).to_string(), None, false),
                net::Part::Data(b) => say("data", String::new(), Some(b), false),
            });
            match done { Ok(()) => say("end", String::new(), None, true), Err(f) => say("fail", serde_json::json!({ "code": f.code, "message": f.message }).to_string(), None, true) }
        });
        Ok(id)
    }); }
    { let x = x.clone(); door!("run", move |spec: String| -> u32 {
        let spec: serde_json::Value = serde_json::from_str(&spec).unwrap_or_default();
        let id = x.id(); let tx = x.tx.clone(); let stop = Arc::new(AtomicBool::new(false));
        x.busy.borrow_mut().insert(id, true);
        { let stop = stop.clone(); x.stops.borrow_mut().insert(id, Box::new(move || stop.store(true, Ordering::SeqCst))); }
        std::thread::spawn(move || {
            let job = process::Run {
                file: spec["file"].as_str().unwrap_or("").into(), args: strings(&spec["args"]), cwd: spec["cwd"].as_str().map(Into::into),
                env: if spec["env"].is_object() { Some(pairs(&spec["env"])) } else { None }, input: spec["input"].as_str().map(|s| s.as_bytes().to_vec()),
                timeout: spec["timeout"].as_u64().unwrap_or(0), max: spec["maxBuffer"].as_u64().unwrap_or(1024 * 1024) as usize,
            };
            let text = match process::run(job, stop) {
                Ok(d) => serde_json::json!({ "code": d.code, "killed": d.killed, "tooLong": d.too_long, "aborted": d.aborted, "out": String::from_utf8_lossy(&d.out), "err": String::from_utf8_lossy(&d.err) }),
                Err(f) => serde_json::json!({ "fail": { "code": f.code, "message": f.message } }),
            };
            let _ = tx.send(Msg::News { id, kind: "done", text: text.to_string(), bytes: None, last: true });
        });
        id
    }); }
    { let x = x.clone(); door!("input", move || -> u32 {
        let id = x.id(); let tx = x.tx.clone(); x.busy.borrow_mut().insert(id, true);
        std::thread::spawn(move || { use std::io::Read; let mut b = Vec::new(); let _ = std::io::stdin().read_to_end(&mut b); let _ = tx.send(Msg::News { id, kind: "end", text: String::new(), bytes: Some(b), last: true }); });
        id
    }); }
    { let x = x.clone(); door!("stop", move |id: u32| { if let Some(stop) = x.stops.borrow().get(&id) { stop(); } }); }
    { let x = x.clone(); door!("worker", move |file: String| -> u32 {
        let id = x.id(); let tx = x.tx.clone(); let up = tx.clone();
        let setup = Setup { main: file, argv: vec![], worker: true, stay: true, parent: Some((id, up)), ..x.setup.clone() };
        let (to, handle) = crate::start(setup);
        x.busy.borrow_mut().insert(id, true); x.workers.borrow_mut().insert(id, to);
        std::thread::spawn(move || { let code = handle.join().unwrap_or(1); let _ = tx.send(Msg::News { id, kind: "exit", text: code.to_string(), bytes: None, last: true }); });
        id
    }); }
    { let x = x.clone(); door!("toWorker", move |id: u32, text: String| { if let Some(w) = x.workers.borrow().get(&id) { let _ = w.send(Msg::Signal { name: "message".into(), text }); } }); }
    { let x = x.clone(); door!("endWorker", move |id: u32| { if let Some(w) = x.workers.borrow().get(&id) { let _ = w.send(Msg::Stop); } }); }
    { let x = x.clone(); door!("toParent", move |text: String| { if let Some((id, up)) = &x.setup.parent { let _ = up.send(Msg::News { id: *id, kind: "message", text, bytes: None, last: false }); } }); }
    { let x = x.clone(); door!("reply", move |ctx: Ctx<'js>, id: u32, text: String, block: Value<'js>| -> Result<()> {
        let block = if block.is_null() || block.is_undefined() { Vec::new() } else { data(&ctx, &block)? };
        if let Some(r) = x.replies.borrow_mut().remove(&id) { r(text, block); } Ok(())
    }); }
    { let x = x.clone(); door!("host", move |ctx: Ctx, what: String, args: String| x.setup.host.now(&what, &args).map_err(|m| throw(&ctx, Fail::new("ERR_HOST", m)))); }
    { let x = x.clone(); door!("hostLater", move |ctx: Ctx<'js>, what: String, args: String, body: Value<'js>| -> Result<u32> {
        let body = if body.is_null() || body.is_undefined() { None } else { Some(data(&ctx, &body)?) };
        let id = x.id(); let tx = x.tx.clone(); x.busy.borrow_mut().insert(id, true);
        x.setup.host.later(&what, &args, body, Box::new(move |r| { let _ = tx.send(match r {
            Ok((text, bytes)) => Msg::News { id, kind: "done", text, bytes, last: true },
            Err(m) => Msg::News { id, kind: "fail", text: m, bytes: None, last: true },
        }); }));
        Ok(id)
    }); }
    if x.setup.checks { crate::native::listen(ctx, &n, x.clone())?; }
    ctx.globals().set("__native", n)
}

/// A small server for the checks, which stand in for a local AI. Not in the app.
fn listen<'js>(ctx: &Ctx<'js>, n: &Object<'js>, x: Rc<Inside>) -> Result<()> {
    use std::io::{Read, Write};
    use std::net::{Shutdown, TcpListener, TcpStream};
    use std::sync::Mutex;
    type Lines = Arc<Mutex<std::collections::HashMap<u32, TcpStream>>>;
    let lines: Lines = Default::default(); let counter = Arc::new(std::sync::atomic::AtomicU32::new(1));
    { let (x, lines) = (x.clone(), lines.clone());
      n.set("listen", Function::new(ctx.clone(), move |ctx: Ctx, port: u16| -> Result<Vec<u32>> {
        let server = TcpListener::bind(("127.0.0.1", port)).map_err(|e| throw(&ctx, Fail::io(&e, "listen", "127.0.0.1")))?;
        let port = server.local_addr().map(|a| a.port()).unwrap_or(0);
        let id = x.id(); let tx = x.tx.clone(); let (lines, counter) = (lines.clone(), counter.clone()); let over = Arc::new(AtomicBool::new(false));
        x.busy.borrow_mut().insert(id, true);
        { let (over, lines) = (over.clone(), lines.clone()); x.stops.borrow_mut().insert(id, Box::new(move || { if !over.swap(true, Ordering::SeqCst) { let _ = TcpStream::connect(("127.0.0.1", port)); for (_, s) in lines.lock().unwrap().drain() { let _ = s.shutdown(Shutdown::Both); } } })); }
        std::thread::spawn(move || {
            for stream in server.incoming() {
                if over.load(Ordering::SeqCst) { break; }
                let Ok(mut stream) = stream else { continue }; let line = counter.fetch_add(1, Ordering::SeqCst); let tx = tx.clone(); let lines = lines.clone();
                if let Ok(copy) = stream.try_clone() { lines.lock().unwrap().insert(line, copy); }
                std::thread::spawn(move || {
                    let mut buf = [0u8; 16384];
                    loop { match stream.read(&mut buf) { Ok(k) if k > 0 => { let _ = tx.send(Msg::News { id, kind: "line", text: line.to_string(), bytes: Some(buf[..k].to_vec()), last: false }); } _ => break } }
                    let _ = tx.send(Msg::News { id, kind: "gone", text: line.to_string(), bytes: None, last: false });
                });
            }
            let _ = tx.send(Msg::News { id, kind: "closed", text: String::new(), bytes: None, last: true });
        });
        Ok(vec![id, port as u32])
      })?)?; }
    { let lines = lines.clone(); n.set("lineWrite", Function::new(ctx.clone(), move |ctx: Ctx<'js>, line: u32, v: Value<'js>| -> Result<bool> { let b = data(&ctx, &v)?; Ok(match lines.lock().unwrap().get_mut(&line) { Some(s) => s.write_all(&b).is_ok(), None => false }) })?)?; }
    n.set("lineEnd", Function::new(ctx.clone(), move |line: u32| { if let Some(s) = lines.lock().unwrap().remove(&line) { let _ = s.shutdown(Shutdown::Both); } })?)?;
    Ok(())
}
