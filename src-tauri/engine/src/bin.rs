//! `perflw-engine file.js …`: one script, as `node file.js` would run it. For the project's checks.
fn main() {
    let argv: Vec<String> = std::env::args().collect();
    let Some(file) = argv.get(1) else { eprintln!("perflw-engine <file.js> …"); std::process::exit(64) };
    let file = std::path::absolute(file).unwrap().to_string_lossy().into_owned();
    std::process::exit(perflw_engine::run_script(&file, argv, true));
}
