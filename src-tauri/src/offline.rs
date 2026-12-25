//! Songs kept on this PC: downloads the user asked for, and a cache of songs
//! they played (oldest dropped first once it passes its size limit).
//!
//! Files live in the app's data folder:
//!   offline/downloads/<id>.audio   offline/downloads/<id>.mime
//!   offline/cache/<id>.audio       offline/cache/<id>.mime
//!   offline/downloads/<id>.link    the path of a file in the user's own folder (files.rs);
//!                                  <id>.v.link for a song's video
//! The stream:// handler (stream.rs) plays these before going online.

use std::{
    collections::HashSet,
    fs,
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::stream::{self, Streams};

const PIECE: u64 = 1024 * 1024; // small enough that the progress moves

#[derive(Clone, Copy, PartialEq)]
pub enum Kind {
    Downloads,
    Cache,
}

impl Kind {
    fn folder(self) -> &'static str {
        match self {
            Kind::Downloads => "downloads",
            Kind::Cache => "cache",
        }
    }
    fn parse(s: &str) -> Result<Kind, String> {
        match s {
            "download" => Ok(Kind::Downloads),
            "cache" => Ok(Kind::Cache),
            _ => Err("kind must be download or cache".into()),
        }
    }
}

pub fn root<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|d| d.join("offline"))
        .map_err(|e| format!("no data folder: {e}"))
}

fn folder<R: Runtime>(app: &AppHandle<R>, kind: Kind) -> Result<PathBuf, String> {
    let dir = root(app)?.join(kind.folder());
    fs::create_dir_all(&dir).map_err(|e| format!("can't make {}: {e}", dir.display()))?;
    Ok(dir)
}

/// The saved file for a song and its MIME type, if it's on this PC.
pub fn local_file<R: Runtime>(app: &AppHandle<R>, id: &str) -> Option<(PathBuf, String)> {
    if !stream::valid_id(id) {
        return None;
    }
    let root = root(app).ok()?;
    if let Some(path) = linked(app, id).filter(|p| p.is_file()) {
        let mime = mime_of(&path).to_string();
        return Some((path, mime));
    }
    for kind in [Kind::Downloads, Kind::Cache] {
        let dir = root.join(kind.folder());
        let audio = dir.join(format!("{id}.audio"));
        if audio.is_file() {
            let mime = fs::read_to_string(dir.join(format!("{id}.mime"))).unwrap_or_else(|_| "audio/webm".into());
            return Some((audio, mime.trim().to_string()));
        }
    }
    None
}

/// The downloaded file for "<id>" or "<id>.v", wherever the user keeps it.
pub fn linked<R: Runtime>(app: &AppHandle<R>, stem: &str) -> Option<PathBuf> {
    let text = fs::read_to_string(root(app).ok()?.join("downloads").join(format!("{stem}.link"))).ok()?;
    let path = PathBuf::from(text.trim());
    is_ours(&path).then_some(path)
}

/// Only the kinds of file Kairos writes are played, or deleted, through a link.
fn is_ours(path: &Path) -> bool {
    path.is_absolute() && matches!(path.extension().and_then(|e| e.to_str()), Some("opus" | "m4a" | "mp4"))
}

fn mime_of(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()) {
        Some("opus") => "audio/ogg",
        Some("m4a") => "audio/mp4",
        _ => "video/mp4",
    }
}

/// Remembers where a finished download is.
pub fn remember<R: Runtime>(app: &AppHandle<R>, stem: &str, path: &Path) -> Result<(), String> {
    fs::write(folder(app, Kind::Downloads)?.join(format!("{stem}.link")), path.display().to_string()).map_err(|e| e.to_string())
}

/// The copy of a song kept from playing it.
pub fn kept_file<R: Runtime>(app: &AppHandle<R>, id: &str) -> Option<(PathBuf, String)> {
    let dir = root(app).ok()?.join("cache");
    let path = dir.join(format!("{id}.audio"));
    let mime = fs::read_to_string(dir.join(format!("{id}.mime"))).ok()?;
    path.is_file().then(|| (path, mime.trim().to_string()))
}

/// Reads bytes [start, end] of a file, at most `max` of them.
pub fn read_range(path: &Path, start: u64, end: u64, max: u64) -> std::io::Result<Vec<u8>> {
    let mut f = fs::File::open(path)?;
    f.seek(SeekFrom::Start(start))?;
    let len = (end - start + 1).min(max);
    let mut buf = Vec::with_capacity(len as usize);
    f.take(len).read_to_end(&mut buf)?;
    Ok(buf)
}

fn busy() -> &'static Mutex<HashSet<String>> {
    static BUSY: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    BUSY.get_or_init(Default::default)
}

#[derive(Clone, Serialize)]
struct Progress {
    id: String,
    done: u64,
    total: u64,
}

/// Saves a song that's registered for streaming (stream_register ran first).
/// Returns the file size. A cached song asked for as a download is just moved.
#[tauri::command]
pub async fn offline_save<R: Runtime>(
    app: AppHandle<R>,
    state: tauri::State<'_, Streams>,
    id: String,
    kind: String,
    cache_limit_mb: u64,
) -> Result<u64, String> {
    let kind = Kind::parse(&kind)?;
    if !stream::valid_id(&id) {
        return Err("bad video id".into());
    }
    let dir = folder(&app, kind)?;
    let target = dir.join(format!("{id}.audio"));
    if target.is_file() {
        return Ok(fs::metadata(&target).map(|m| m.len()).unwrap_or(0));
    }
    if kind == Kind::Downloads {
        // Already cached: promote it instead of downloading again.
        let cache = folder(&app, Kind::Cache)?;
        let from = cache.join(format!("{id}.audio"));
        if from.is_file() {
            fs::rename(&from, &target).map_err(|e| e.to_string())?;
            let _ = fs::rename(cache.join(format!("{id}.mime")), dir.join(format!("{id}.mime")));
            return Ok(fs::metadata(&target).map(|m| m.len()).unwrap_or(0));
        }
    } else if local_file(&app, &id).is_some() {
        return Ok(0); // already downloaded
    }
    let entry = state.get(&id).ok_or("play the song once first, so its link is known")?;

    if !busy().lock().map_err(|_| "busy table poisoned")?.insert(id.clone()) {
        return Err("already saving this song".into());
    }
    let result = fetch(&app, &id, &entry, &dir).await;
    busy().lock().map(|mut b| b.remove(&id)).ok();
    let size = result?;
    if kind == Kind::Cache {
        trim_cache(&app, cache_limit_mb.saturating_mul(1024 * 1024));
    }
    Ok(size)
}

async fn fetch<R: Runtime>(app: &AppHandle<R>, id: &str, e: &stream::Entry, dir: &Path) -> Result<u64, String> {
    let part = dir.join(format!("{id}.part"));
    let mut file = fs::File::create(&part).map_err(|e| e.to_string())?;
    let mut done = 0u64;
    while done < e.length {
        let end = (done + PIECE - 1).min(e.length - 1);
        let bytes = match stream::fetch_range(e, done, end).await {
            Ok(b) if !b.is_empty() => b,
            Ok(_) => {
                let _ = fs::remove_file(&part);
                return Err("youtube sent nothing".into());
            }
            Err(msg) => {
                let _ = fs::remove_file(&part);
                return Err(msg);
            }
        };
        file.write_all(&bytes).map_err(|e| e.to_string())?;
        done += bytes.len() as u64;
        let _ = app.emit("offline-progress", Progress { id: id.to_string(), done, total: e.length });
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);
    fs::write(dir.join(format!("{id}.mime")), &e.mime).map_err(|e| e.to_string())?;
    fs::rename(&part, dir.join(format!("{id}.audio"))).map_err(|e| e.to_string())?;
    Ok(done)
}

fn files(dir: &Path) -> Vec<(String, u64, std::time::SystemTime)> {
    let Ok(read) = fs::read_dir(dir) else { return Vec::new() };
    read.flatten()
        .filter_map(|f| {
            let name = f.file_name().into_string().ok()?;
            let id = name.strip_suffix(".audio")?.to_string();
            let meta = f.metadata().ok()?;
            Some((id, meta.len(), meta.modified().unwrap_or(std::time::UNIX_EPOCH)))
        })
        .collect()
}

/// Drops the oldest cached songs until the cache fits in `limit` bytes.
fn trim_cache<R: Runtime>(app: &AppHandle<R>, limit: u64) {
    let Ok(dir) = folder(app, Kind::Cache) else { return };
    let mut all = files(&dir);
    all.sort_by_key(|(_, _, t)| *t);
    let mut total: u64 = all.iter().map(|(_, s, _)| s).sum();
    for (id, size, _) in all {
        if total <= limit {
            break;
        }
        let _ = fs::remove_file(dir.join(format!("{id}.audio")));
        let _ = fs::remove_file(dir.join(format!("{id}.mime")));
        total = total.saturating_sub(size);
    }
}

#[derive(Serialize)]
pub struct Saved {
    id: String,
    kind: &'static str,
    size: u64,
}

#[tauri::command(async)] // off the window's thread: with many songs it takes long enough to freeze the app
pub fn offline_list<R: Runtime>(app: AppHandle<R>) -> Result<Vec<Saved>, String> {
    let mut out = Vec::new();
    for (kind, name) in [(Kind::Downloads, "download"), (Kind::Cache, "cache")] {
        for (id, size, _) in files(&folder(&app, kind)?) {
            out.push(Saved { id, kind: name, size });
        }
    }
    let dir = folder(&app, Kind::Downloads)?;
    for f in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let Some(stem) = f.file_name().into_string().ok().and_then(|n| n.strip_suffix(".link").map(str::to_string)) else { continue };
        let Some(path) = linked(&app, &stem) else { continue };
        let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        // Gone from its folder: the user deleted it. If the whole folder is gone, a drive may just be unplugged.
        if size == 0 && path.parent().is_some_and(Path::is_dir) {
            let _ = fs::remove_file(f.path());
            continue;
        }
        let (id, kind) = stem.strip_suffix(".v").map_or((stem.as_str(), "download"), |id| (id, "video"));
        out.push(Saved { id: id.to_string(), kind, size });
    }
    Ok(out)
}

#[tauri::command(async)]
pub fn offline_remove<R: Runtime>(app: AppHandle<R>, id: String, video: Option<bool>) -> Result<(), String> {
    if !stream::valid_id(&id) {
        return Err("bad video id".into());
    }
    let video = video == Some(true);
    let stem = format!("{id}{}", if video { ".v" } else { "" });
    if let Some(path) = linked(&app, &stem) {
        if path.is_file() {
            fs::remove_file(&path).map_err(|e| format!("Couldn't delete {}: {e}", path.display()))?;
        }
        let _ = fs::remove_file(folder(&app, Kind::Downloads)?.join(format!("{stem}.link")));
    }
    if video {
        return Ok(());
    }
    for kind in [Kind::Downloads, Kind::Cache] {
        let dir = folder(&app, kind)?;
        let _ = fs::remove_file(dir.join(format!("{id}.audio")));
        let _ = fs::remove_file(dir.join(format!("{id}.mime")));
    }
    Ok(())
}

#[tauri::command(async)]
pub fn offline_clear_cache<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    trim_cache(&app, 0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kinds() {
        assert!(Kind::parse("download").is_ok());
        assert!(Kind::parse("cache").is_ok());
        assert!(Kind::parse("../x").is_err());
    }

    #[test]
    fn links_only_to_our_files() {
        let abs = std::env::temp_dir();
        assert!(is_ours(&abs.join("a.m4a")));
        assert!(!is_ours(&abs.join("a.exe")));
        assert!(!is_ours(Path::new("a.m4a")));
    }

    #[test]
    fn ranges_from_file() {
        let p = std::env::temp_dir().join("kairos-offline-test.bin");
        fs::write(&p, b"0123456789").unwrap();
        assert_eq!(read_range(&p, 2, 5, 100).unwrap(), b"2345");
        assert_eq!(read_range(&p, 2, 9, 3).unwrap(), b"234");
        let _ = fs::remove_file(p);
    }
}
