//! Reading and writing backup files. The path always comes from the system's
//! Save or Open dialog, and only `.json` files are touched.

use std::path::Path;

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_json() {
        assert!(check("C:/x/kairos.json").is_ok());
        assert!(check("C:/x/kairos.JSON").is_ok());
        assert!(check("C:/x/kairos.exe").is_err());
        assert!(check("C:/x/kairos").is_err());
    }
}
