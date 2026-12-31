//! Files and folders, one at a time and at once (the callers read, change and write with no wait in between).
use crate::fail::{Fail, Res};
use std::fs;
use std::io::Write;
use std::path::Path;
use std::time::UNIX_EPOCH;

pub struct Stat {
    pub kind: &'static str,
    pub size: f64,
    pub mtime: f64,
    pub mode: u32,
}
fn kind_of(t: fs::FileType) -> &'static str {
    if t.is_symlink() { "link" } else if t.is_dir() { "dir" } else if t.is_file() { "file" } else { "other" }
}
pub fn read(path: &str) -> Res<Vec<u8>> {
    if Path::new(path).is_dir() {
        return Err(Fail::new("EISDIR", "EISDIR: illegal operation on a directory, read"));
    }
    fs::read(path).map_err(|e| Fail::io(&e, "open", path))
}
#[cfg(unix)]
fn set_mode(options: &mut fs::OpenOptions, mode: u32) {
    use std::os::unix::fs::OpenOptionsExt;
    options.mode(mode);
}
#[cfg(not(unix))]
fn set_mode(_options: &mut fs::OpenOptions, _mode: u32) {}

pub fn write(path: &str, data: &[u8], flag: &str, mode: u32) -> Res<()> {
    let mut options = fs::OpenOptions::new();
    match flag {
        "wx" => options.write(true).create_new(true),
        "a" => options.append(true).create(true),
        "r+" => options.write(true),
        _ => options.write(true).create(true).truncate(true),
    };
    set_mode(&mut options, mode);
    if flag != "wx" && Path::new(path).is_dir() {
        return Err(Fail::new("EISDIR", format!("EISDIR: illegal operation on a directory, open '{path}'")));
    }
    let mut file = options.open(path).map_err(|e| Fail::io(&e, "open", path))?;
    file.write_all(data).map_err(|e| Fail::io(&e, "write", path))
}
pub fn stat(path: &str, follow: bool) -> Res<Stat> {
    let meta = if follow { fs::metadata(path) } else { fs::symlink_metadata(path) };
    let meta = meta.map_err(|e| Fail::io(&e, if follow { "stat" } else { "lstat" }, path))?;
    let mtime = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs_f64() * 1000.0).unwrap_or(0.0);
    #[cfg(unix)]
    let mode = { use std::os::unix::fs::MetadataExt; meta.mode() };
    #[cfg(not(unix))]
    let mode = if meta.is_dir() { 0o40666 } else if meta.permissions().readonly() { 0o100444 } else { 0o100666 };
    Ok(Stat { kind: kind_of(meta.file_type()), size: meta.len() as f64, mtime, mode })
}
pub fn exists(path: &str) -> bool {
    !path.is_empty() && fs::metadata(path).is_ok()
}
fn make(path: &Path, mode: u32) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        fs::DirBuilder::new().mode(mode).create(path)
    }
    #[cfg(not(unix))]
    {
        let _ = mode;
        fs::create_dir(path)
    }
}
/// With `recursive`: the first folder that had to be made, or nothing.
pub fn mkdir(path: &str, recursive: bool, mode: u32) -> Res<Option<String>> {
    let target = Path::new(path);
    if !recursive {
        return make(target, mode).map(|_| None).map_err(|e| Fail::io(&e, "mkdir", path));
    }
    if target.is_dir() {
        return Ok(None);
    }
    let mut missing = vec![target];
    let mut at = target;
    while let Some(up) = at.parent() {
        if up.as_os_str().is_empty() || up.exists() { break; }
        missing.push(up);
        at = up;
    }
    let first = missing.last().map(|p| p.to_string_lossy().into_owned());
    for folder in missing.iter().rev() {
        if let Err(e) = make(folder, mode) {
            if !folder.is_dir() { return Err(Fail::io(&e, "mkdir", path)); }
        }
    }
    Ok(first)
}
pub fn list(path: &str) -> Res<Vec<(String, &'static str)>> {
    let mut out = Vec::new();
    for entry in fs::read_dir(path).map_err(|e| Fail::io(&e, "scandir", path))? {
        let entry = entry.map_err(|e| Fail::io(&e, "scandir", path))?;
        let kind = entry.file_type().map(kind_of).unwrap_or("other");
        out.push((entry.file_name().to_string_lossy().into_owned(), kind));
    }
    out.sort();
    Ok(out)
}
#[cfg(windows)]
fn delete_file(path: &Path) -> std::io::Result<()> {
    // Windows refuses to delete a read-only file; Node takes the mark off first.
    match fs::remove_file(path) {
        Err(e) if e.raw_os_error() == Some(5) => {
            let meta = fs::symlink_metadata(path)?;
            let mut rights = meta.permissions();
            if meta.is_dir() || !rights.readonly() { return Err(e); }
            #[allow(clippy::permissions_set_readonly_false)]
            rights.set_readonly(false);
            fs::set_permissions(path, rights)?;
            fs::remove_file(path)
        }
        other => other,
    }
}
#[cfg(not(windows))]
fn delete_file(path: &Path) -> std::io::Result<()> { fs::remove_file(path) }

pub fn unlink(path: &str) -> Res<()> { delete_file(Path::new(path)).map_err(|e| Fail::io(&e, "unlink", path)) }
pub fn rmdir(path: &str) -> Res<()> { fs::remove_dir(path).map_err(|e| Fail::io(&e, "rmdir", path)) }
fn remove_tree(path: &Path) -> std::io::Result<()> {
    let meta = fs::symlink_metadata(path)?;
    if meta.is_dir() {
        for entry in fs::read_dir(path)? { remove_tree(&entry?.path())?; }
        return fs::remove_dir(path);
    }
    #[cfg(windows)]
    if meta.file_type().is_symlink() && fs::remove_dir(path).is_ok() { return Ok(()); } // a link to a folder: only the link goes
    delete_file(path)
}
pub fn rm(path: &str, recursive: bool, force: bool) -> Res<()> {
    let target = Path::new(path);
    let meta = match fs::symlink_metadata(target) {
        Ok(meta) => meta,
        Err(e) => {
            let fail = Fail::io(&e, "rm", path);
            return if force && fail.code == "ENOENT" { Ok(()) } else { Err(fail) };
        }
    };
    if meta.is_dir() && !recursive {
        return Err(Fail::new("ERR_FS_EISDIR", format!("Path is a directory: rm returned EISDIR (is a directory) {path}")));
    }
    let mut last = None;
    for _ in 0..if recursive { 5 } else { 1 } {
        match remove_tree(target) {
            Ok(()) => return Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(e) => { last = Some(e); std::thread::sleep(std::time::Duration::from_millis(20)); }
        }
    }
    Err(Fail::io(&last.unwrap(), "rm", path))
}
pub fn rename(from: &str, to: &str) -> Res<()> {
    fs::rename(from, to).map_err(|e| { let mut f = Fail::io(&e, "rename", from); f.message.push_str(&format!(" -> '{to}'")); f })
}
pub fn copy_file(from: &str, to: &str, exclusive: bool) -> Res<()> {
    if exclusive && fs::symlink_metadata(to).is_ok() {
        return Err(Fail::new("EEXIST", format!("EEXIST: file already exists, copyfile '{from}' -> '{to}'")));
    }
    fs::copy(from, to).map(|_| ()).map_err(|e| { let mut f = Fail::io(&e, "copyfile", from); f.message.push_str(&format!(" -> '{to}'")); f })
}
pub fn real_path(path: &str) -> Res<String> {
    let real = fs::canonicalize(path).map_err(|e| Fail::io(&e, "realpath", path))?.to_string_lossy().into_owned();
    if let Some(rest) = real.strip_prefix(r"\\?\UNC\") { return Ok(format!(r"\\{rest}")); }
    Ok(real.strip_prefix(r"\\?\").map(str::to_owned).unwrap_or(real))
}
