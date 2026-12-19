//! Music files on this PC, from the folders the user added.
//!
//! A scan walks those folders, reads each file's tags, and gives every song an
//! id ("lf" + a hash of its path). The table id -> path lives here, so the
//! webview can only ever play or show files that a scan of the user's own
//! folders found: stream://localhost/local/<id> and /cover/<id>.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

use lofty::prelude::*;
use serde::Serialize;

const AUDIO: &[&str] = &["mp3", "m4a", "aac", "flac", "ogg", "opus", "wav", "webm"];
const MAX_FILES: usize = 20_000;
const MAX_DEPTH: usize = 8;

#[derive(Default)]
pub struct Library(Mutex<HashMap<String, PathBuf>>);

impl Library {
    pub fn path(&self, id: &str) -> Option<PathBuf> {
        self.0.lock().ok()?.get(id).cloned()
    }
}

#[derive(Serialize)]
pub struct LocalSong {
    id: String,
    title: String,
    artist: Option<String>,
    album: Option<String>,
    duration: u64,
    cover: bool,
    path: String,
}

/// FNV-1a of the path: stable across app versions, so likes and playlists keep working.
pub fn id_for(path: &Path) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in path.to_string_lossy().as_bytes() {
        h ^= u64::from(*b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!("lf{h:016x}")
}

pub fn is_local_id(id: &str) -> bool {
    id.len() == 18 && id.starts_with("lf") && id[2..].bytes().all(|b| b.is_ascii_hexdigit())
}

pub fn mime_for(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("mp3") => "audio/mpeg",
        Some("m4a") | Some("aac") => "audio/mp4",
        Some("flac") => "audio/flac",
        Some("ogg") | Some("opus") => "audio/ogg",
        Some("wav") => "audio/wav",
        Some("webm") => "audio/webm",
        _ => "application/octet-stream",
    }
}

fn walk(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > MAX_DEPTH || out.len() >= MAX_FILES {
        return;
    }
    let Ok(read) = fs::read_dir(dir) else { return };
    for entry in read.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        let path = entry.path();
        if kind.is_dir() {
            // Skip hidden and system folders.
            let hidden = path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with('.') || n.starts_with('$'));
            if !hidden {
                walk(&path, depth + 1, out);
            }
        } else if kind.is_file() {
            let audio = path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| AUDIO.contains(&e.to_ascii_lowercase().as_str()));
            if audio {
                out.push(path);
                if out.len() >= MAX_FILES {
                    return;
                }
            }
        }
    }
}

fn read_song(path: &Path) -> LocalSong {
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("Unknown").to_string();
    let mut song = LocalSong {
        id: id_for(path),
        title: stem,
        artist: None,
        album: None,
        duration: 0,
        cover: false,
        path: path.display().to_string(),
    };
    if let Ok(file) = lofty::read_from_path(path) {
        song.duration = file.properties().duration().as_secs();
        if let Some(tag) = file.primary_tag().or_else(|| file.first_tag()) {
            if let Some(t) = tag.title().filter(|t| !t.trim().is_empty()) {
                song.title = t.trim().to_string();
            }
            song.artist = tag.artist().map(|a| a.trim().to_string()).filter(|a| !a.is_empty());
            song.album = tag.album().map(|a| a.trim().to_string()).filter(|a| !a.is_empty());
            song.cover = !tag.pictures().is_empty();
        }
    }
    song
}

/// Scans the folders and remembers what it found. Runs off the main thread.
#[tauri::command]
pub async fn local_scan(state: tauri::State<'_, Library>, folders: Vec<String>) -> Result<Vec<LocalSong>, String> {
    let songs = tauri::async_runtime::spawn_blocking(move || {
        let mut files = Vec::new();
        for f in &folders {
            let p = PathBuf::from(f);
            if p.is_dir() {
                walk(&p, 0, &mut files);
            }
        }
        files.sort();
        files.dedup();
        files.iter().map(|p| read_song(p)).collect::<Vec<_>>()
    })
    .await
    .map_err(|e| e.to_string())?;
    let mut map = state.0.lock().map_err(|_| "library table poisoned")?;
    map.clear();
    for s in &songs {
        map.insert(s.id.clone(), PathBuf::from(&s.path));
    }
    Ok(songs)
}

/// The embedded cover of a scanned song, with its MIME type.
pub fn cover(path: &Path) -> Option<(Vec<u8>, String)> {
    let file = lofty::read_from_path(path).ok()?;
    let tag = file.primary_tag().or_else(|| file.first_tag())?;
    let pic = tag.pictures().first()?;
    let mime = pic.mime_type().map(|m| m.as_str().to_string()).unwrap_or_else(|| "image/jpeg".into());
    Some((pic.data().to_vec(), mime))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids() {
        let id = id_for(Path::new("C:/Music/a.mp3"));
        assert!(is_local_id(&id));
        assert_ne!(id, id_for(Path::new("C:/Music/b.mp3")));
        assert!(!is_local_id("dQw4w9WgXcQ"));
        assert!(!is_local_id("lf../../etc/passwd"));
    }

    #[test]
    fn finds_audio_only() {
        let dir = std::env::temp_dir().join("kairos-local-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("sub")).unwrap();
        fs::write(dir.join("a.mp3"), b"x").unwrap();
        fs::write(dir.join("sub/b.FLAC"), b"x").unwrap();
        fs::write(dir.join("c.txt"), b"x").unwrap();
        let mut out = Vec::new();
        walk(&dir, 0, &mut out);
        assert_eq!(out.len(), 2);
        assert_eq!(read_song(&dir.join("a.mp3")).title, "a");
        let _ = fs::remove_dir_all(&dir);
    }
}
