//! How far this PC's clock is off, for Listen together: everyone in a room must mean the same by "now".
//! Asks the time server Android phones use themselves (SNTP), as Kairos on Android does.

use std::net::UdpSocket;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn now() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |d| d.as_secs_f64() * 1000.0)
}

/// An NTP time (seconds since 1900, then a fraction) as Unix milliseconds.
fn unix_ms(b: &[u8]) -> f64 {
    let part = |i: usize| f64::from(u32::from_be_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]));
    (part(0) - 2_208_988_800.0) * 1000.0 + part(4) * 1000.0 / 4_294_967_296.0
}

/// Milliseconds to add to this PC's clock: the quickest of three answers, as a slow one is less exact.
#[tauri::command(async)]
pub fn clock_offset() -> Result<f64, String> {
    let ask = || -> std::io::Result<(f64, f64)> {
        let s = UdpSocket::bind("0.0.0.0:0")?;
        s.set_read_timeout(Some(Duration::from_secs(2)))?;
        s.connect("time.android.com:123")?;
        let mut b = [0u8; 48];
        b[0] = 0x1B; // version 3, a client asking
        let sent = now();
        s.send(&b)?;
        if s.recv(&mut b)? < 48 {
            return Err(std::io::ErrorKind::InvalidData.into());
        }
        let back = now();
        Ok((back - sent, (unix_ms(&b[32..40]) - sent + unix_ms(&b[40..48]) - back) / 2.0))
    };
    let mut got: Vec<_> = (0..3).filter_map(|_| ask().ok()).collect();
    got.sort_by(|a, b| a.0.total_cmp(&b.0));
    got.first().map(|g| g.1).ok_or_else(|| "no time server answered".into())
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_ntp_time() {
        // 1 January 1970 is second 2208988800 of NTP time; half the fraction's range is half a second.
        let mut b = [0u8; 8];
        b[..4].copy_from_slice(&2_208_988_801u32.to_be_bytes());
        b[4] = 0x80;
        assert_eq!(super::unix_ms(&b), 1500.0);
    }
}
