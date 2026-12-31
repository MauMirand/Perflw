//! Compiles the rules with the engine that will run them, so that a start has nothing to compile. The result is a list of
//! [length][name][length]["code" or "text"][length][bytes].
use rquickjs::{qjs, Context, Runtime};
use std::io::Read;

fn compiled(ctx: &rquickjs::Ctx, name: &str, source: &str, strict: bool) -> Vec<u8> {
    let text = std::ffi::CString::new(source).expect("no zero in a source"); let file = std::ffi::CString::new(name).unwrap();
    // SAFETY: the text ends with a zero and outlives the call; the value and the bytes are given back.
    unsafe {
        let raw = ctx.as_raw().as_ptr();
        let flags = qjs::JS_EVAL_TYPE_GLOBAL | qjs::JS_EVAL_FLAG_COMPILE_ONLY | if strict { qjs::JS_EVAL_FLAG_STRICT } else { 0 };
        let made = qjs::JS_Eval(raw, text.as_ptr(), source.len() as _, file.as_ptr(), flags as i32);
        if qjs::JS_IsException(made) { panic!("{name}: {:?}", ctx.catch().as_exception().map(|e| (e.message(), e.stack()))); }
        let mut size = 0; let bytes = qjs::JS_WriteObject(raw, &mut size, made, qjs::JS_WRITE_OBJ_BYTECODE as i32);
        assert!(!bytes.is_null(), "{name} could not be written");
        let out = std::slice::from_raw_parts(bytes, size as usize).to_vec();
        qjs::js_free(raw, bytes.cast()); qjs::JS_FreeValue(raw, made); out
    }
}

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../page");
    println!("cargo:rerun-if-changed=../rules.bin");
    println!("cargo:rerun-if-changed=../engine/js");
    let mut text = String::new();
    flate2::read::ZlibDecoder::new(&std::fs::read("../rules.bin").expect("npm run tauri:prepare")[..]).read_to_string(&mut text).expect("the rules");
    let files: std::collections::BTreeMap<String, String> = serde_json::from_str(&text).expect("the rules");
    let runtime = Runtime::new().unwrap(); runtime.set_max_stack_size(0); let context = Context::full(&runtime).unwrap(); let mut out: Vec<u8> = vec![];
    let mut put = |name: &str, kind: &str, bytes: &[u8]| for part in [name.as_bytes(), kind.as_bytes(), bytes] { out.extend((part.len() as u32).to_le_bytes()); out.extend(part); };
    context.with(|ctx| {
        for name in ["codec", "path", "base", "node", "electron", "checks", "wrap", "start"] {
            let source = std::fs::read_to_string(format!("../engine/js/{name}.js")).unwrap(); let name = format!("perflw:{name}"); put(&name, "code", &compiled(&ctx, &name, &source, true));
        }
        for (name, source) in &files { if name.ends_with(".json") { put(name, "text", source.as_bytes()); } else { put(name, "code", &compiled(&ctx, name, source, false)); } }
    });
    std::fs::write(std::path::Path::new(&std::env::var("OUT_DIR").unwrap()).join("rules.code"), out).unwrap();
    tauri_build::build()
}
