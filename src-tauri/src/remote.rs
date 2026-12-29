//! Lets your phone control Kairos over your own Wi-Fi. This only carries lines of text between the phone and the page:
//! the page (src/player/remote.ts) encrypts, checks and obeys them, so nothing here has to be trusted.
//! This PC always does the calling: nothing here listens, so there is no door to open in the Windows firewall.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Shutdown, SocketAddr, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

const PORT: u16 = 47654; // the phone's: online/Remote.kt has the same
const LONGEST: u64 = 512 * 1024; // bytes in a line: a long queue of songs
const QUIET: Duration = Duration::from_secs(40); // a phone says something every 10 s

/// The phones on the line, by number.
#[derive(Default)]
pub struct Remote(Arc<Mutex<HashMap<u32, TcpStream>>>);

static NEXT: AtomicU32 = AtomicU32::new(1);

/// This PC's addresses, the one the internet goes through first. Nothing is sent: a UDP "connection" only picks a route.
fn addresses() -> Vec<IpAddr> {
    ["192.168.1.1:9", "10.0.0.1:9", "172.16.0.1:9", "8.8.8.8:9"]
        .iter()
        .rev()
        .filter_map(|to| {
            let s = UdpSocket::bind("0.0.0.0:0").ok()?;
            s.connect(to).ok()?;
            Some(s.local_addr().ok()?.ip())
        })
        .filter(|ip| !ip.is_loopback())
        .fold(Vec::new(), |mut all, ip| {
            if !all.contains(&ip) {
                all.push(ip);
            }
            all
        })
}

#[derive(serde::Serialize)]
pub struct Around {
    name: String,
    phones: Vec<String>,
}

/// Asks the Wi-Fi which phones have Kairos open and paired with a PC. The question has nothing else in it.
#[tauri::command(async)]
pub fn remote_find() -> Around {
    let ask = |ip: IpAddr| {
        let s = UdpSocket::bind((ip, 0)).ok()?;
        s.set_broadcast(true).ok()?;
        s.set_read_timeout(Some(Duration::from_millis(100))).ok()?;
        s.send_to(b"kairos?", ("255.255.255.255", PORT)).ok()?;
        Some(s)
    };
    let asked: Vec<_> = addresses().into_iter().filter_map(ask).collect();
    let mut phones = Vec::new();
    let end = Instant::now() + Duration::from_millis(700);
    let mut b = [0u8; 16];
    while !asked.is_empty() && Instant::now() < end {
        for s in &asked {
            if let Ok((n, from)) = s.recv_from(&mut b) {
                let ip = from.ip().to_string();
                if &b[..n] == b"kairos!" && !phones.contains(&ip) {
                    phones.push(ip);
                }
            }
        }
    }
    Around { name: std::env::var("COMPUTERNAME").unwrap_or_else(|_| "PC".into()), phones }
}

/// Calls a phone. What it says arrives as "remote" events: (line, "line", text), then (line, "gone", "").
#[tauri::command(async)]
pub fn remote_connect(app: AppHandle, remote: State<Remote>, ip: IpAddr) -> Result<u32, String> {
    let stream = TcpStream::connect_timeout(&SocketAddr::new(ip, PORT), Duration::from_secs(3)).map_err(|e| e.to_string())?;
    let _ = stream.set_read_timeout(Some(QUIET));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_nodelay(true);
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let all = remote.0.clone();
    all.lock().unwrap().insert(id, stream.try_clone().map_err(|e| e.to_string())?);
    std::thread::spawn(move || {
        let mut from = BufReader::new(stream);
        while let Some(line) = read_line(&mut from) {
            let _ = app.emit_to("main", "remote", (id, "line", line));
        }
        all.lock().unwrap().remove(&id);
        let _ = from.get_ref().shutdown(Shutdown::Both);
        let _ = app.emit_to("main", "remote", (id, "gone", ""));
    });
    Ok(id)
}

/// The next line, or None when the phone hung up, went quiet, or sent something that isn't a line.
fn read_line(from: &mut impl BufRead) -> Option<String> {
    let mut line = String::new();
    let n = from.take(LONGEST).read_line(&mut line).ok()?;
    (n > 0 && line.ends_with('\n')).then(|| line.trim_end().to_owned())
}

#[tauri::command(async)]
pub fn remote_send(remote: State<Remote>, id: u32, line: String) {
    // Written outside the lock: a phone that stopped reading would hold up the others.
    let Some(mut to) = remote.0.lock().unwrap().get(&id).and_then(|s| s.try_clone().ok()) else { return };
    if to.write_all(format!("{line}\n").as_bytes()).is_err() {
        let _ = to.shutdown(Shutdown::Both);
    }
}

#[tauri::command(async)]
pub fn remote_close(remote: State<Remote>, id: u32) {
    if let Some(s) = remote.0.lock().unwrap().get(&id) {
        let _ = s.shutdown(Shutdown::Both);
    }
}

#[cfg(test)]
mod tests {
    use super::read_line;

    #[test]
    fn takes_whole_lines_only() {
        let mut from = std::io::Cursor::new(b"one\r\ntwo\nhalf".to_vec());
        assert_eq!(read_line(&mut from).as_deref(), Some("one"));
        assert_eq!(read_line(&mut from).as_deref(), Some("two"));
        assert_eq!(read_line(&mut from), None);
        let mut long = std::io::Cursor::new(vec![b'a'; super::LONGEST as usize + 9]);
        assert_eq!(read_line(&mut long), None);
    }
}
