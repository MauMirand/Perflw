//! Errors as Node reports them: a code such as ENOENT and a message that begins with it. The app's rules look at both.
use std::io;

#[derive(Debug, Clone)]
pub struct Fail {
    pub code: String,
    pub message: String,
}
pub type Res<T> = std::result::Result<T, Fail>;

impl Fail {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Fail { code: code.into(), message: message.into() }
    }
    /// `EBUSY: resource busy or locked, open 'C:\…'`
    pub fn io(error: &io::Error, call: &str, path: &str) -> Self {
        let code = code_of(error);
        Fail::new(code, format!("{code}: {}, {call} '{path}'", words(code)))
    }
}

#[cfg(windows)]
fn raw_code(raw: i32) -> Option<&'static str> {
    // The same table as libuv, which Node and Electron use.
    Some(match raw {
        2 | 3 | 15 | 53 | 67 | 123 | 126 | 161 | 267 => "ENOENT",
        5 | 1314 => "EPERM",
        32 | 33 | 231 | 170 => "EBUSY",
        80 | 183 => "EEXIST",
        145 => "ENOTEMPTY",
        112 | 39 => "ENOSPC",
        17 => "EXDEV",
        4 => "EMFILE",
        19 => "EROFS",
        87 => "EINVAL",
        206 => "ENAMETOOLONG",
        1113 => "ECHARSET",
        10061 => "ECONNREFUSED",
        10054 => "ECONNRESET",
        10060 => "ETIMEDOUT",
        _ => return None,
    })
}
#[cfg(unix)]
fn raw_code(raw: i32) -> Option<&'static str> {
    Some(match raw {
        libc::ENOENT => "ENOENT",
        libc::EPERM => "EPERM",
        libc::EACCES => "EACCES",
        libc::EBUSY => "EBUSY",
        libc::EEXIST => "EEXIST",
        libc::ENOTEMPTY => "ENOTEMPTY",
        libc::ENOSPC => "ENOSPC",
        libc::EXDEV => "EXDEV",
        libc::EMFILE => "EMFILE",
        libc::EROFS => "EROFS",
        libc::EINVAL => "EINVAL",
        libc::EISDIR => "EISDIR",
        libc::ENOTDIR => "ENOTDIR",
        libc::ELOOP => "ELOOP",
        libc::ENAMETOOLONG => "ENAMETOOLONG",
        libc::ECONNREFUSED => "ECONNREFUSED",
        libc::ECONNRESET => "ECONNRESET",
        libc::ETIMEDOUT => "ETIMEDOUT",
        _ => return None,
    })
}
pub fn code_of(error: &io::Error) -> &'static str {
    if let Some(code) = error.raw_os_error().and_then(raw_code) {
        return code;
    }
    match error.kind() {
        io::ErrorKind::NotFound => "ENOENT",
        io::ErrorKind::PermissionDenied => "EACCES",
        io::ErrorKind::AlreadyExists => "EEXIST",
        io::ErrorKind::ConnectionRefused => "ECONNREFUSED",
        io::ErrorKind::ConnectionReset | io::ErrorKind::ConnectionAborted | io::ErrorKind::UnexpectedEof => "ECONNRESET",
        io::ErrorKind::TimedOut | io::ErrorKind::WouldBlock => "ETIMEDOUT",
        io::ErrorKind::InvalidInput => "EINVAL",
        _ => "EIO",
    }
}
fn words(code: &str) -> &'static str {
    match code {
        "ENOENT" => "no such file or directory",
        "EPERM" => "operation not permitted",
        "EACCES" => "permission denied",
        "EBUSY" => "resource busy or locked",
        "EEXIST" => "file already exists",
        "ENOTEMPTY" => "directory not empty",
        "ENOSPC" => "no space left on device",
        "EXDEV" => "cross-device link not permitted",
        "EMFILE" => "too many open files",
        "EROFS" => "read-only file system",
        "EINVAL" => "invalid argument",
        "EISDIR" => "illegal operation on a directory",
        "ENOTDIR" => "not a directory",
        "ELOOP" => "too many symbolic links encountered",
        "ENAMETOOLONG" => "name too long",
        _ => "i/o error",
    }
}
