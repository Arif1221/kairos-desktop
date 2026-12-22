//! Updates Kairos from its own GitHub releases: download the installer, check it
//! against the SHA-256 GitHub publishes for it, then run it when the user says so.
//! The page can only say "go"; which file is fetched and run is decided here.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{ipc::Channel, AppHandle, Manager, State};

const LATEST: &str = "https://api.github.com/repos/Arif1221/kairos-desktop/releases/latest";
const FILES: &str = "https://github.com/Arif1221/kairos-desktop/releases/download/";
const MAX_BYTES: u64 = 300 * 1024 * 1024;

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
    digest: Option<String>,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<Asset>,
}

#[derive(Clone)]
struct Ready {
    path: PathBuf,
    sha256: String,
}

/// The checked installer waiting to be run.
#[derive(Default)]
pub struct Updater(Mutex<Option<Ready>>);

#[derive(Clone, Serialize)]
pub struct Progress {
    done: u64,
    total: u64,
}

fn parts(v: &str) -> Vec<u64> {
    v.trim_start_matches('v').split('.').map(|n| n.parse().unwrap_or(0)).collect()
}

/// The installer to fetch and its SHA-256, if this release is newer and the file is safe to use.
fn pick(rel: &Release, mine: &str) -> Result<(String, u64, String), String> {
    if rel.draft || rel.prerelease || parts(&rel.tag_name) <= parts(mine) {
        return Err("You already have the newest version.".into());
    }
    let a = rel.assets.iter().find(|a| a.name.ends_with("-setup.exe")).ok_or("This release has no Windows installer.")?;
    if !a.browser_download_url.starts_with(FILES) || a.size > MAX_BYTES {
        return Err("The installer isn't where it should be.".into());
    }
    let sha = a.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).unwrap_or("").to_lowercase();
    if sha.len() != 64 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("GitHub gave no fingerprint to check the installer with.".into());
    }
    Ok((a.browser_download_url.clone(), a.size, sha))
}

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

async fn fetch(mine: &str, mut progress: impl FnMut(Progress)) -> Result<(Vec<u8>, String), String> {
    let net = |e: reqwest::Error| format!("Couldn't reach GitHub: {e}");
    let http = reqwest::Client::builder()
        .user_agent("Kairos-Music-desktop")
        .https_only(true)
        .connect_timeout(std::time::Duration::from_secs(20))
        .read_timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(net)?;
    let text = http.get(LATEST).send().await.and_then(|r| r.error_for_status()).map_err(net)?.text().await.map_err(net)?;
    let rel: Release = serde_json::from_str(&text).map_err(|_| "GitHub's answer made no sense.")?;
    let (url, total, want) = pick(&rel, mine)?;
    let mut res = http.get(url).send().await.and_then(|r| r.error_for_status()).map_err(net)?;
    let mut bytes = Vec::with_capacity(total as usize);
    while let Some(chunk) = res.chunk().await.map_err(net)? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() as u64 > total {
            break;
        }
        progress(Progress { done: bytes.len() as u64, total });
    }
    if bytes.len() as u64 != total || sha256(&bytes) != want {
        return Err("The download was damaged. Try again.".into());
    }
    Ok((bytes, want))
}

#[tauri::command]
pub async fn update_download(app: AppHandle, state: State<'_, Updater>, progress: Channel<Progress>) -> Result<(), String> {
    let mine = app.package_info().version.to_string();
    let (bytes, sha) = fetch(&mine, |p| _ = progress.send(p)).await?;
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("update");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("Kairos-setup.exe");
    std::fs::write(&path, bytes).map_err(|e| format!("Couldn't save the update: {e}"))?;
    *state.0.lock().unwrap() = Some(Ready { path, sha256: sha });
    Ok(())
}

fn unchanged(path: &Path, sha: &str) -> bool {
    std::fs::read(path).is_ok_and(|b| sha256(&b) == sha)
}

/// Runs the installer with only a progress window; it closes Kairos, updates it and opens it again.
#[tauri::command]
pub fn update_install(app: AppHandle, state: State<'_, Updater>) -> Result<(), String> {
    let ready = state.0.lock().unwrap().clone().ok_or("Download the update first.")?;
    if !unchanged(&ready.path, &ready.sha256) {
        return Err("The installer changed after it was checked. Download it again.".into());
    }
    std::process::Command::new(&ready.path)
        .args(["/P", "/R", "/UPDATE"])
        .spawn()
        .map_err(|e| format!("Couldn't start the installer: {e}"))?;
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, url: &str, digest: Option<&str>) -> Release {
        let asset = Asset { name: "Kairos_x64-setup.exe".into(), size: 10, digest: digest.map(Into::into), browser_download_url: url.into() };
        Release { tag_name: tag.into(), draft: false, prerelease: false, assets: vec![asset] }
    }

    #[test]
    fn picks_only_newer_checked_files_from_our_releases() {
        let sha = format!("sha256:{}", "a".repeat(64));
        let good = format!("{FILES}v0.10.0/Kairos_x64-setup.exe");
        assert!(pick(&release("v0.10.0", &good, Some(&sha)), "0.9.9").is_ok());
        assert!(pick(&release("v0.9.9", &good, Some(&sha)), "0.9.9").is_err());
        assert!(pick(&release("v0.9.0", &good, Some(&sha)), "0.10.0").is_err());
        assert!(pick(&release("v0.10.0", "https://example.com/a-setup.exe", Some(&sha)), "0.9.9").is_err());
        assert!(pick(&release("v0.10.0", &good, None), "0.9.9").is_err());
        assert!(pick(&release("v0.10.0", &good, Some("sha256:zz")), "0.9.9").is_err());
    }

    /// Downloads the real newest installer and checks it, without running it.
    /// cargo test -- --ignored real_download
    #[test]
    #[ignore = "needs the internet"]
    fn real_download() {
        let mut last = 0;
        let (bytes, _) = tauri::async_runtime::block_on(fetch("0.0.1", |p| last = p.done)).unwrap();
        assert!(bytes.starts_with(b"MZ") && last == bytes.len() as u64);
    }
}
