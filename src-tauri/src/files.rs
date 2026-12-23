//! Downloads as normal music and video files in a folder you can see.
//!
//! The page asks for each step: fetch YouTube's streams into temporary files (dl_fetch), read them
//! (dl_read), write the finished file with its title, cover and lyrics inside (dl_create, dl_write,
//! dl_finish). The app then remembers where the file is in offline/downloads/<id>.link, or
//! <id>.v.link for a video, so it plays from there with no network.

use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde::Serialize;
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Emitter, Manager, Runtime, State,
};

use crate::{
    offline,
    stream::{self, Streams},
};

const PIECE: u64 = 1024 * 1024;
const KINDS: [&str; 3] = ["opus", "m4a", "mp4"];

struct Open {
    file: fs::File,
    part: PathBuf,
    folder: PathBuf,
    name: String,
    kind: String,
}

#[derive(Default)]
pub struct Files {
    open: Mutex<HashMap<String, Open>>,
    stopped: Mutex<HashSet<String>>,
}

/// One download: a song's id, and whether it's the video.
fn stem(id: &str, video: bool) -> Result<String, String> {
    if !stream::valid_id(id) {
        return Err("bad video id".into());
    }
    Ok(format!("{id}{}", if video { ".v" } else { "" }))
}

fn temp<R: Runtime>(app: &AppHandle<R>, stem: &str, part: &str) -> Result<PathBuf, String> {
    if part != "audio" && part != "video" {
        return Err("part must be audio or video".into());
    }
    let dir = offline::root(app)?.join("tmp");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{stem}.{part}")))
}

fn clear_temp<R: Runtime>(app: &AppHandle<R>, stem: &str) {
    for part in ["audio", "video"] {
        if let Ok(p) = temp(app, stem, part) {
            let _ = fs::remove_file(p);
        }
    }
}

/// Where downloads go: the folder you picked, or Music\Kairos.
fn folder<R: Runtime>(app: &AppHandle<R>, picked: Option<String>) -> Result<PathBuf, String> {
    match picked.filter(|p| !p.trim().is_empty()) {
        Some(p) if Path::new(&p).is_absolute() => Ok(PathBuf::from(p)),
        Some(_) => Err("That isn't a full folder path.".into()),
        None => app.path().audio_dir().map(|d| d.join("Kairos")).map_err(|e| format!("no Music folder: {e}")),
    }
}

/// A plain file name: nothing in it may point to another folder.
fn plain_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 600 && !name.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']) && !name.starts_with('.') && !name.chars().any(char::is_control)
}

/// "Name.m4a", or "Name (2).m4a" when that's taken, so a file you have is never replaced.
fn free_path(folder: &Path, name: &str, kind: &str) -> PathBuf {
    let first = folder.join(format!("{name}.{kind}"));
    if !first.exists() {
        return first;
    }
    (2..).map(|n| folder.join(format!("{name} ({n}).{kind}"))).find(|p| !p.exists()).unwrap_or(first)
}

#[derive(Clone, Serialize)]
struct Progress {
    id: String,
    video: bool,
    part: String,
    done: u64,
    total: u64,
}

fn pause(ms: u64) -> impl std::future::Future<Output = ()> {
    let wait = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(std::time::Duration::from_millis(ms)));
    async move {
        let _ = wait.await;
    }
}

/// Downloads a registered stream (slot "dl" for the sound, "dlv" for the picture) into a temporary file.
#[tauri::command]
pub async fn dl_fetch<R: Runtime>(
    app: AppHandle<R>,
    streams: State<'_, Streams>,
    files: State<'_, Files>,
    id: String,
    video: bool,
    part: String,
) -> Result<u64, String> {
    let stem = stem(&id, video)?;
    let path = temp(&app, &stem, &part)?;
    let slot = if part == "video" { "dlv" } else { "dl" };
    let entry = streams.get(&format!("{slot}/{id}")).ok_or("no link for this song yet")?;
    let mut out = fs::File::create(&path).map_err(|e| e.to_string())?;
    let mut done = 0u64;
    let mut slips = 0;
    while done < entry.length {
        if files.stopped.lock().map_err(|_| "poisoned")?.contains(&stem) {
            return Err("cancelled".into());
        }
        let end = (done + PIECE - 1).min(entry.length - 1);
        match stream::fetch_range(&entry, done, end).await {
            Ok(b) if !b.is_empty() => {
                out.write_all(&b).map_err(|e| disk(&e))?;
                done += b.len() as u64;
                slips = 0;
                let _ = app.emit("dl-progress", Progress { id: id.clone(), video, part: part.clone(), done, total: entry.length });
            }
            Ok(_) => return Err("youtube sent nothing".into()),
            Err(msg) if msg == "expired" => return Err(msg),
            // A short drop in the connection shouldn't lose the whole download.
            Err(msg) => {
                slips += 1;
                if slips > 3 {
                    return Err(msg);
                }
                pause(1000 * slips).await;
            }
        }
    }
    out.flush().map_err(|e| disk(&e))?;
    Ok(done)
}

fn disk(e: &std::io::Error) -> String {
    if e.kind() == std::io::ErrorKind::StorageFull { "The disk is full.".into() } else { e.to_string() }
}

/// Uses the copy kept from playing the song, so it isn't downloaded twice. Gives its type, or nothing.
#[tauri::command(async)]
pub fn dl_from_cache<R: Runtime>(app: AppHandle<R>, id: String) -> Result<Option<String>, String> {
    let to = temp(&app, &stem(&id, false)?, "audio")?;
    let Some((path, mime)) = offline::kept_file(&app, &id) else { return Ok(None) };
    fs::copy(path, to).map_err(|e| disk(&e))?;
    Ok(Some(mime))
}

#[tauri::command(async)]
pub fn dl_size<R: Runtime>(app: AppHandle<R>, id: String, video: bool, part: String) -> Result<u64, String> {
    let path = temp(&app, &stem(&id, video)?, &part)?;
    fs::metadata(path).map(|m| m.len()).map_err(|e| e.to_string())
}

/// Bytes [start, end) of a temporary file.
#[tauri::command(async)]
pub fn dl_read<R: Runtime>(app: AppHandle<R>, id: String, video: bool, part: String, start: u64, end: u64) -> Result<Response, String> {
    if end <= start || end - start > 64 * PIECE {
        return Err("bad range".into());
    }
    let path = temp(&app, &stem(&id, video)?, &part)?;
    offline::read_range(&path, start, end - 1, u64::MAX).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn dl_create<R: Runtime>(app: AppHandle<R>, files: State<'_, Files>, id: String, video: bool, folder: Option<String>, name: String, kind: String) -> Result<(), String> {
    let stem = stem(&id, video)?;
    if !KINDS.contains(&kind.as_str()) || !plain_name(&name) {
        return Err("bad file name".into());
    }
    let folder = self::folder(&app, folder)?;
    fs::create_dir_all(&folder).map_err(|e| format!("Can't use the folder {}: {e}", folder.display()))?;
    let part = folder.join(format!("{stem}.{kind}.part"));
    let file = fs::File::create(&part).map_err(|e| format!("Can't write to {}: {e}", folder.display()))?;
    files.open.lock().map_err(|_| "poisoned")?.insert(stem, Open { file, part, folder, name, kind });
    Ok(())
}

fn numbers(v: &serde_json::Value) -> Option<Vec<u8>> {
    v.as_array()?.iter().map(|n| n.as_u64().and_then(|n| u8::try_from(n).ok())).collect()
}

/// Writes a piece of the finished file. The bytes are the body; x-key and x-at say which file and where.
#[tauri::command(async)]
pub fn dl_write(files: State<'_, Files>, request: Request<'_>) -> Result<(), String> {
    let head = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok());
    let key = head("x-key").ok_or("no key")?;
    let at: u64 = head("x-at").and_then(|v| v.parse().ok()).ok_or("no position")?;
    let copied;
    let bytes: &[u8] = match request.body() {
        InvokeBody::Raw(b) => b,
        // When its fast channel fails, Tauri sends the bytes as a list of numbers.
        InvokeBody::Json(v) => {
            copied = numbers(v).ok_or("no bytes")?;
            &copied
        }
    };
    let mut open = files.open.lock().map_err(|_| "poisoned")?;
    let f = &mut open.get_mut(key).ok_or("that file isn't open")?.file;
    f.seek(SeekFrom::Start(at)).and_then(|_| f.write_all(bytes)).map_err(|e| disk(&e))
}

#[derive(Serialize)]
pub struct Done {
    size: u64,
    path: String,
}

#[tauri::command(async)]
pub fn dl_finish<R: Runtime>(app: AppHandle<R>, files: State<'_, Files>, id: String, video: bool) -> Result<Done, String> {
    let stem = stem(&id, video)?;
    let mut open = files.open.lock().map_err(|_| "poisoned")?;
    let o = open.remove(&stem).ok_or("that file isn't open")?;
    o.file.sync_all().map_err(|e| disk(&e))?;
    drop(o.file);
    let path = free_path(&o.folder, &o.name, &o.kind);
    fs::rename(&o.part, &path).map_err(|e| e.to_string())?;
    drop(open);
    clear_temp(&app, &stem);
    offline::remember(&app, &stem, &path)?;
    Ok(Done { size: fs::metadata(&path).map(|m| m.len()).unwrap_or(0), path: path.display().to_string() })
}

/// Stops a running download, or clears up after one that failed.
#[tauri::command(async)]
pub fn dl_abort<R: Runtime>(app: AppHandle<R>, files: State<'_, Files>, id: String, video: bool, stop: bool) -> Result<(), String> {
    let stem = stem(&id, video)?;
    {
        let mut stopped = files.stopped.lock().map_err(|_| "poisoned")?;
        if stop {
            stopped.insert(stem);
            return Ok(()); // the page clears up once its step has ended
        }
        stopped.remove(&stem);
    }
    if let Some(o) = files.open.lock().map_err(|_| "poisoned")?.remove(&stem) {
        drop(o.file);
        let _ = fs::remove_file(o.part);
    }
    clear_temp(&app, &stem);
    Ok(())
}

/// The folder downloads go to, for Settings.
#[tauri::command]
pub fn dl_folder<R: Runtime>(app: AppHandle<R>, picked: Option<String>) -> Result<String, String> {
    folder(&app, picked).map(|p| p.display().to_string())
}

/// Shows a downloaded file in Explorer.
#[tauri::command(async)]
pub fn dl_show<R: Runtime>(app: AppHandle<R>, id: String, video: bool) -> Result<(), String> {
    let path = offline::linked(&app, &stem(&id, video)?).filter(|p| p.is_file()).ok_or("This one is kept inside Kairos, not in a folder.")?;
    tauri_plugin_opener::reveal_item_in_dir(path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_in_the_folder() {
        assert!(plain_name("Arijit Singh - Kesariya"));
        assert!(plain_name("আমার হিয়ার মাঝে"));
        assert!(!plain_name("../x"));
        assert!(!plain_name("a\\b"));
        assert!(!plain_name("C:x"));
        assert!(!plain_name(""));
    }

    #[test]
    fn never_replaces_a_file() {
        let dir = std::env::temp_dir().join("kairos-free-path");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(free_path(&dir, "a", "m4a"), dir.join("a.m4a"));
        fs::write(dir.join("a.m4a"), b"x").unwrap();
        assert_eq!(free_path(&dir, "a", "m4a"), dir.join("a (2).m4a"));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn bytes_as_numbers() {
        assert_eq!(numbers(&serde_json::json!([0, 7, 255])), Some(vec![0, 7, 255]));
        assert_eq!(numbers(&serde_json::json!([256])), None);
        assert_eq!(numbers(&serde_json::json!({ "a": 1 })), None);
    }

    #[test]
    fn stems() {
        assert_eq!(stem("NJAv_7lHUIU", true).unwrap(), "NJAv_7lHUIU.v");
        assert!(stem("../../x", false).is_err());
    }
}
