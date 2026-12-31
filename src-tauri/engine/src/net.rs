//! The only connection of the app: plain HTTP to a program on this same computer (Ollama or another local AI app).
//! ADR-031: Perflw works without the internet. An address that is not this computer is refused here as well, below the app's rules.
use crate::fail::{code_of, Fail};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, Shutdown, SocketAddr, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub enum Part { Head { status: u16, reason: String, headers: Vec<(String, String)> }, Data(Vec<u8>) }

/// Lets another thread end a request: closing the connection also stops the model that is writing.
#[derive(Clone, Default)]
pub struct Stop(Arc<Mutex<(bool, Option<TcpStream>)>>);
impl Stop {
    pub fn now(&self) {
        let mut inside = self.0.lock().unwrap();
        inside.0 = true;
        if let Some(stream) = inside.1.take() { let _ = stream.shutdown(Shutdown::Both); }
    }
    fn hold(&self, stream: &TcpStream) -> bool {
        let mut inside = self.0.lock().unwrap();
        if inside.0 { return false; }
        inside.1 = stream.try_clone().ok();
        true
    }
}
fn net(e: &std::io::Error, what: &str) -> Fail { let code = code_of(e); Fail::new(code, format!("{what} {code}")) }

fn addresses(host: &str) -> Vec<IpAddr> {
    match host {
        "localhost" => vec![IpAddr::V4(Ipv4Addr::LOCALHOST), IpAddr::V6(Ipv6Addr::LOCALHOST)],
        "127.0.0.1" => vec![IpAddr::V4(Ipv4Addr::LOCALHOST)],
        "[::1]" => vec![IpAddr::V6(Ipv6Addr::LOCALHOST)],
        _ => vec![],
    }
}
/// Nothing listens there: Linux says so at once, Windows tries three times and takes two seconds. On its own computer one try is
/// enough, so it is told not to repeat (libuv, and so Node, does the same).
fn connect(place: SocketAddr) -> std::io::Result<TcpStream> {
    let socket = socket2::Socket::new(socket2::Domain::for_address(place), socket2::Type::STREAM, None)?;
    #[cfg(windows)]
    {
        use std::os::windows::io::AsRawSocket;
        use windows_sys::Win32::Networking::WinSock::{WSAIoctl, SIO_TCP_INITIAL_RTO, TCP_INITIAL_RTO_PARAMETERS};
        let once = TCP_INITIAL_RTO_PARAMETERS { Rtt: u16::MAX, MaxSynRetransmissions: u8::MAX - 1 }; // "as it is", "none"
        let mut told = 0;
        unsafe { WSAIoctl(socket.as_raw_socket() as _, SIO_TCP_INITIAL_RTO, &once as *const _ as _, size_of_val(&once) as u32, std::ptr::null_mut(), 0, &mut told, std::ptr::null_mut(), None); }
    }
    socket.connect_timeout(&place.into(), Duration::from_secs(10))?;
    Ok(socket.into())
}
pub fn request(address: &str, method: &str, headers: &[(String, String)], body: Option<&[u8]>, stop: &Stop, mut part: impl FnMut(Part)) -> Result<(), Fail> {
    let url = url::Url::parse(address).map_err(|_| Fail::new("ERR_INVALID_URL", "Invalid URL"))?;
    let host = url.host_str().unwrap_or("");
    let places = addresses(host);
    if url.scheme() != "http" || places.is_empty() { return Err(Fail::new("EACCES", "Perflw works offline and talks only to this computer.")); }
    let port = url.port_or_known_default().unwrap_or(80);
    let mut stream = None;
    let mut last = Fail::new("ECONNREFUSED", "connect ECONNREFUSED");
    for ip in places {
        match connect(SocketAddr::new(ip, port)) {
            Ok(s) => { stream = Some(s); break; }
            Err(e) => last = net(&e, "connect"),
        }
    }
    let Some(mut stream) = stream else { return Err(last) };
    let _ = stream.set_nodelay(true);
    if !stop.hold(&stream) { return Err(Fail::new("ABORT_ERR", "This operation was aborted")); }

    let mut head = format!("{method} {}{} HTTP/1.1\r\nhost: {host}:{port}\r\nconnection: close\r\n", url.path(), url.query().map(|q| format!("?{q}")).unwrap_or_default());
    let mut has_accept = false;
    for (name, value) in headers {
        let clean = |s: &str| s.chars().filter(|c| *c != '\r' && *c != '\n').collect::<String>();
        let low = name.to_ascii_lowercase();
        if low == "host" || low == "connection" || low == "content-length" { continue; }
        has_accept |= low == "accept";
        head.push_str(&format!("{}: {}\r\n", clean(name), clean(value)));
    }
    if !has_accept { head.push_str("accept: */*\r\n"); }
    if let Some(b) = body { head.push_str(&format!("content-length: {}\r\n", b.len())); } else if method != "GET" && method != "HEAD" { head.push_str("content-length: 0\r\n"); }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes()).map_err(|e| net(&e, "write"))?;
    if let Some(b) = body { stream.write_all(b).map_err(|e| net(&e, "write"))?; }

    let mut reader = BufReader::with_capacity(16 * 1024, stream);
    loop {
        let first = line(&mut reader)?;
        let mut words = first.splitn(3, ' ');
        let version = words.next().unwrap_or("");
        let status: u16 = words.next().and_then(|s| s.parse().ok()).unwrap_or(0);
        if !version.starts_with("HTTP/1.") || status == 0 { return Err(Fail::new("HPE_INVALID_CONSTANT", "The local program did not answer with HTTP.")); }
        let reason = words.next().unwrap_or("").to_owned();
        let mut found = Vec::new();
        loop {
            let text = line(&mut reader)?;
            if text.is_empty() { break; }
            if found.len() > 200 { return Err(Fail::new("HPE_HEADER_OVERFLOW", "Header overflow")); }
            if let Some((name, value)) = text.split_once(':') { found.push((name.trim().to_ascii_lowercase(), value.trim().to_owned())); }
        }
        if (100..200).contains(&status) { continue; }
        let get = |name: &str| found.iter().find(|h| h.0 == name).map(|h| h.1.clone());
        let chunked = get("transfer-encoding").is_some_and(|v| v.to_ascii_lowercase().contains("chunked"));
        let length = get("content-length").and_then(|v| v.parse::<u64>().ok());
        let nothing = method == "HEAD" || status == 204 || status == 304;
        part(Part::Head { status, reason, headers: found });
        if nothing { return Ok(()); }
        if chunked { return chunks(&mut reader, &mut part); }
        return match length {
            Some(n) => copy(&mut reader, n, &mut part),
            None => { let mut buf = vec![0; 16 * 1024]; loop { match reader.read(&mut buf) { Ok(0) => return Ok(()), Ok(n) => part(Part::Data(buf[..n].to_vec())), Err(e) => return Err(net(&e, "read")) } } }
        };
    }
}
fn line(reader: &mut impl BufRead) -> Result<String, Fail> {
    let mut raw = Vec::new();
    let n = reader.take(64 * 1024).read_until(b'\n', &mut raw).map_err(|e| net(&e, "read"))?;
    if n == 0 || raw.last() != Some(&b'\n') { return Err(Fail::new("ECONNRESET", "read ECONNRESET")); }
    while matches!(raw.last(), Some(b'\n' | b'\r')) { raw.pop(); }
    Ok(raw.iter().map(|b| *b as char).collect())
}
fn copy(reader: &mut impl BufRead, mut left: u64, part: &mut impl FnMut(Part)) -> Result<(), Fail> {
    let mut buf = vec![0; 16 * 1024];
    while left > 0 {
        let want = left.min(buf.len() as u64) as usize;
        match reader.read(&mut buf[..want]) {
            Ok(0) => return Err(Fail::new("ECONNRESET", "read ECONNRESET")),
            Ok(n) => { left -= n as u64; part(Part::Data(buf[..n].to_vec())); }
            Err(e) => return Err(net(&e, "read")),
        }
    }
    Ok(())
}
fn chunks(reader: &mut impl BufRead, part: &mut impl FnMut(Part)) -> Result<(), Fail> {
    loop {
        let size = line(reader)?;
        let size = u64::from_str_radix(size.split(';').next().unwrap_or("").trim(), 16).map_err(|_| Fail::new("HPE_INVALID_CHUNK_SIZE", "Invalid character in chunk size"))?;
        if size == 0 { while !line(reader)?.is_empty() {} return Ok(()); }
        copy(reader, size, part)?;
        line(reader)?;
    }
}
