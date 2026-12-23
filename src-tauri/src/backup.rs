//! Reading and writing backup files. The path always comes from the system's
//! Save or Open dialog, and only `.json` files are touched.

use std::{
    fs,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};

const MAX_BYTES: u64 = 64 * 1024 * 1024;

fn check(path: &str) -> Result<&Path, String> {
    let p = Path::new(path);
    match p.extension().and_then(|e| e.to_str()) {
        Some(e) if e.eq_ignore_ascii_case("json") => Ok(p),
        _ => Err("A Kairos backup must be a .json file.".into()),
    }
}

#[tauri::command]
pub fn backup_write(path: String, contents: String) -> Result<(), String> {
    std::fs::write(check(&path)?, contents).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn backup_read(path: String) -> Result<String, String> {
    let p = check(&path)?;
    let size = std::fs::metadata(p).map_err(|e| e.to_string())?.len();
    if size > MAX_BYTES {
        return Err("That file is too big to be a Kairos backup.".into());
    }
    std::fs::read_to_string(p).map_err(|e| e.to_string())
}

const KEEP: usize = 10;

/// Automatic backups go to Documents\Kairos backups, where they outlive an uninstall.
fn auto_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path().document_dir().map(|d| d.join("Kairos backups")).map_err(|e| format!("no Documents folder: {e}"))
}

fn is_auto(name: &str) -> bool {
    name.starts_with("Kairos auto ") && name.ends_with(".json")
}

#[derive(Serialize)]
pub struct Found {
    path: String,
    name: String,
    size: u64,
    at: u64, // ms since 1970
}

fn list(dir: &Path) -> Vec<Found> {
    let Ok(read) = fs::read_dir(dir) else { return Vec::new() };
    let mut all: Vec<Found> = read
        .flatten()
        .filter_map(|f| {
            let name = f.file_name().into_string().ok().filter(|n| is_auto(n))?;
            let meta = f.metadata().ok()?;
            let at = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
            Some(Found { path: f.path().display().to_string(), name, size: meta.len(), at })
        })
        .collect();
    all.sort_by_key(|f| std::cmp::Reverse(f.at));
    all
}

/// Writes today's automatic backup and drops the oldest ones past KEEP.
#[tauri::command(async)]
pub fn backup_auto<R: Runtime>(app: AppHandle<R>, day: String, contents: String) -> Result<(), String> {
    if day.len() != 10 || !day.bytes().all(|b| b.is_ascii_digit() || b == b'-') {
        return Err("bad date".into());
    }
    let dir = auto_dir(&app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // Written beside it first, so a crash halfway can't spoil a good backup.
    let part = dir.join("Kairos auto.part");
    fs::write(&part, contents).map_err(|e| e.to_string())?;
    fs::rename(&part, dir.join(format!("Kairos auto {day}.json"))).map_err(|e| e.to_string())?;
    for old in list(&dir).into_iter().skip(KEEP) {
        let _ = fs::remove_file(old.path);
    }
    Ok(())
}

#[tauri::command(async)]
pub fn backup_list<R: Runtime>(app: AppHandle<R>) -> Result<Vec<Found>, String> {
    Ok(list(&auto_dir(&app)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_its_own_files_are_dropped() {
        assert!(is_auto("Kairos auto 2026-12-23.json"));
        assert!(!is_auto("Kairos backup 2026-12-23.json"));
        assert!(!is_auto("notes.json"));
    }

    #[test]
    fn only_json() {
        assert!(check("C:/x/kairos.json").is_ok());
        assert!(check("C:/x/kairos.JSON").is_ok());
        assert!(check("C:/x/kairos.exe").is_err());
        assert!(check("C:/x/kairos").is_err());
    }
}
