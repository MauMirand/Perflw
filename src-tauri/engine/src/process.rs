//! Other programs on this computer: Office for exact copies, `nvidia-smi`, and the skill scripts a person allowed.
use crate::fail::{code_of, Fail};
use std::io::{Read, Write};
use std::process::{Command, Stdio};
use std::sync::{atomic::{AtomicBool, Ordering}, Arc};
use std::time::{Duration, Instant};

pub struct Run { pub file: String, pub args: Vec<String>, pub cwd: Option<String>, pub env: Option<Vec<(String, String)>>, pub input: Option<Vec<u8>>, pub timeout: u64, pub max: usize }
pub struct Done { pub code: Option<i32>, pub killed: bool, pub too_long: bool, pub aborted: bool, pub out: Vec<u8>, pub err: Vec<u8> }

fn drain(from: impl Read + Send + 'static, max: usize, full: Arc<AtomicBool>) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut from = from; let mut all = Vec::new(); let mut buf = [0u8; 8192];
        while let Ok(n) = from.read(&mut buf) {
            if n == 0 { break; }
            let room = max.saturating_sub(all.len());
            all.extend_from_slice(&buf[..n.min(room)]);
            if n > room { full.store(true, Ordering::SeqCst); break; }
        }
        all
    })
}
pub fn run(job: Run, stop: Arc<AtomicBool>) -> Result<Done, Fail> {
    let mut command = Command::new(&job.file);
    command.args(&job.args).stdout(Stdio::piped()).stderr(Stdio::piped()).stdin(Stdio::piped());
    if let Some(dir) = &job.cwd { command.current_dir(dir); }
    if let Some(env) = job.env { command.env_clear().envs(env.into_iter().filter(|(k, _)| !k.is_empty())); }
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; command.creation_flags(0x0800_0000); } // no console window
    let mut child = command.spawn().map_err(|e| { let code = code_of(&e); Fail::new(code, format!("spawn {} {code}", job.file)) })?;
    let mut stdin = child.stdin.take();
    let input = job.input.unwrap_or_default();
    std::thread::spawn(move || { if let Some(mut pipe) = stdin.take() { let _ = pipe.write_all(&input); } });
    let full = Arc::new(AtomicBool::new(false));
    let out = drain(child.stdout.take().unwrap(), job.max, full.clone());
    let err = drain(child.stderr.take().unwrap(), job.max, full.clone());
    let begun = Instant::now(); let mut killed = false; let mut aborted = false; let mut too_long = false; let mut wait = 2;
    let status = loop {
        match child.try_wait() { Ok(Some(status)) => break Some(status), Ok(None) => {}, Err(_) => break None }
        aborted = stop.load(Ordering::SeqCst);
        too_long = full.load(Ordering::SeqCst);
        if aborted || too_long || (job.timeout > 0 && begun.elapsed() > Duration::from_millis(job.timeout)) {
            killed = true; let _ = child.kill(); break child.wait().ok();
        }
        std::thread::sleep(Duration::from_millis(wait)); wait = (wait * 2).min(50);
    };
    // A grandchild may hold the pipes of a killed program open: what has arrived by then is enough.
    if killed { let end = Instant::now(); while !(out.is_finished() && err.is_finished()) && end.elapsed() < Duration::from_millis(500) { std::thread::sleep(Duration::from_millis(10)); } }
    let take = |h: std::thread::JoinHandle<Vec<u8>>| if killed && !h.is_finished() { Vec::new() } else { h.join().unwrap_or_default() };
    let (out, err) = (take(out), take(err));
    too_long |= full.load(Ordering::SeqCst);
    Ok(Done { code: status.and_then(|s| s.code()), killed, too_long, aborted, out, err })
}
pub fn free_memory() -> (f64, f64) {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        let mut m: MEMORYSTATUSEX = std::mem::zeroed();
        m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        GlobalMemoryStatusEx(&mut m);
        (m.ullAvailPhys as f64, m.ullTotalPhys as f64)
    }
    #[cfg(not(windows))]
    {
        let text = std::fs::read_to_string("/proc/meminfo").unwrap_or_default();
        let get = |k: &str| text.lines().find(|l| l.starts_with(k)).and_then(|l| l.split_whitespace().nth(1)).and_then(|n| n.parse::<f64>().ok()).unwrap_or(0.0) * 1024.0;
        (get("MemAvailable:"), get("MemTotal:"))
    }
}
