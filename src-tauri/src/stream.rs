//! Audio stream for the <audio> element.
//!
//! Why this exists: YouTube's audio links (googlevideo.com) only work with the
//! same User-Agent as the client that asked for them, and the webview's <audio>
//! element can't set headers. So the front end registers a resolved link here,
//! points <audio> at `stream://localhost/<videoId>`, and this handler fetches
//! the requested byte range from YouTube and hands it back.
//!
//! Seeking works because <audio> asks for byte ranges ("Range: bytes=N-"). We
//! answer each one with at most CHUNK bytes and status 206 (Partial Content);
//! the element simply asks for the next range when it needs more.

use std::{
    collections::HashMap,
    sync::{Mutex, OnceLock},
    time::Duration,
};

use tauri::{
    http::{header, Request, Response, StatusCode},
    Manager, UriSchemeContext, UriSchemeResponder,
};

const CHUNK: u64 = 1024 * 1024; // 1 MiB per answer keeps memory flat.

#[derive(Clone)]
pub struct Entry {
    url: String,
    pub mime: String,
    pub length: u64,
    user_agent: String,
}

#[derive(Default)]
pub struct Streams(Mutex<HashMap<String, Entry>>);

impl Streams {
    pub fn get(&self, id: &str) -> Option<Entry> {
        self.0.lock().ok().and_then(|m| m.get(id).cloned())
    }
}

/// Bytes [start, end] of a registered song from YouTube. "expired" means the
/// link was refused (403/410) and a new one is needed.
pub async fn fetch_range(e: &Entry, start: u64, end: u64) -> Result<Vec<u8>, String> {
    let r = http()
        .get(&e.url)
        .header(header::USER_AGENT, &e.user_agent)
        .header(header::RANGE, format!("bytes={start}-{end}"))
        .send()
        .await
        .map_err(|err| format!("network error: {}", err.without_url()))?;
    if r.status() == reqwest::StatusCode::FORBIDDEN || r.status() == reqwest::StatusCode::GONE {
        return Err("expired".into());
    }
    if !r.status().is_success() {
        return Err(format!("youtube refused ({})", r.status().as_u16()));
    }
    r.bytes().await.map(|b| b.to_vec()).map_err(|_| "read error".into())
}

fn http() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(30))
            .build()
            .expect("http client")
    })
}

/// A YouTube video id is 11 characters of letters, digits, '-' and '_'.
pub fn valid_id(id: &str) -> bool {
    id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Only googlevideo.com links over https are accepted, so the webview can't use
/// this command to make the app fetch any other address.
fn valid_url(url: &str) -> bool {
    match reqwest::Url::parse(url) {
        Ok(u) => {
            u.scheme() == "https"
                && u.host_str().is_some_and(|h| h.ends_with(".googlevideo.com"))
        }
        Err(_) => false,
    }
}

/// Saves a link for the <audio> element, after checking YouTube will really
/// serve the whole song: some clients' links play the first few MB and then
/// get refused (403). We ask for one byte at 3/4 of the file; if that's refused
/// the front end tries the next client before playback even starts.
#[tauri::command]
pub async fn stream_register(
    state: tauri::State<'_, Streams>,
    id: String,
    url: String,
    mime: String,
    length: u64,
    user_agent: String,
    slot: Option<String>,
) -> Result<(), String> {
    if !valid_id(&id) {
        return Err("bad video id".into());
    }
    if !valid_url(&url) {
        return Err("only googlevideo.com links can be streamed".into());
    }
    if length == 0 {
        return Err("unknown stream length".into());
    }
    let at = length / 4 * 3;
    let probe = http()
        .get(&url)
        .header(header::USER_AGENT, &user_agent)
        .header(header::RANGE, format!("bytes={at}-{at}"))
        .send()
        .await
        // without_url(): the link is long and private-ish, keep it out of messages.
        .map_err(|e| format!("network error: {}", e.without_url()))?;
    log(&id, &format!("probe byte {at} -> {}", probe.status()));
    if !probe.status().is_success() {
        return Err(format!("youtube refused the link ({})", probe.status().as_u16()));
    }
    let mut map = state.0.lock().map_err(|_| "stream table poisoned")?;
    // Keep the table small: old songs are re-resolved if they're played again.
    if map.len() > 64 {
        map.clear();
    }
    // The same id can be playing, previewing and downloading in different qualities, so each has its own place:
    // "video" a music video's picture, "pre" a preview of one, "dl" and "dlv" a download's sound and picture.
    let key = match slot.as_deref() {
        None => id,
        Some(s @ ("video" | "pre" | "dl" | "dlv")) => format!("{s}/{id}"),
        Some(_) => return Err("bad slot".into()),
    };
    map.insert(key, Entry { url, mime, length, user_agent });
    Ok(())
}

/// Prints what the stream is doing to the terminal running `npm run tauri dev`.
fn log(id: &str, msg: &str) {
    if cfg!(debug_assertions) {
        eprintln!("[stream] {id}: {msg}");
    }
}

#[tauri::command]
pub fn stream_forget(state: tauri::State<'_, Streams>, id: String) {
    if let Ok(mut map) = state.0.lock() {
        map.remove(&id);
    }
}

pub fn protocol<R: tauri::Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let app = ctx.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        let id = id_of(&request);
        // Music files the user added: /local/<id> plays one, /cover/<id> is its picture.
        if let Some(rest) = id.strip_prefix("local/").or_else(|| id.strip_prefix("cover/")) {
            let is_cover = id.starts_with("cover/");
            let path = crate::local::is_local_id(rest).then(|| app.state::<crate::local::Library>().path(rest)).flatten();
            let response = match path {
                None => plain(StatusCode::NOT_FOUND, "not in your music folders"),
                Some(p) if is_cover => match crate::local::cover(&p) {
                    Some((bytes, mime)) => Response::builder()
                        .header(header::CONTENT_TYPE, mime)
                        .header(header::CACHE_CONTROL, "max-age=86400")
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .body(bytes)
                        .unwrap(),
                    None => plain(StatusCode::NOT_FOUND, "no cover"),
                },
                Some(p) => serve_file(&p, crate::local::mime_for(&p), &request),
            };
            responder.respond(response);
            return;
        }
        // A downloaded video: /file/<song id>.
        if let Some(song) = id.strip_prefix("file/") {
            let path = valid_id(song).then(|| crate::offline::linked(&app, &format!("{song}.v"))).flatten();
            responder.respond(match path {
                Some(p) => serve_file(&p, "video/mp4", &request),
                None => plain(StatusCode::NOT_FOUND, "not downloaded"),
            });
            return;
        }
        // A song saved on this PC plays from the file, with no network at all.
        if let Some((path, mime)) = crate::offline::local_file(&app, &id) {
            log(&id, &format!("from saved file, {:?}", request.headers().get(header::RANGE)));
            responder.respond(serve_file(&path, &mime, &request));
            return;
        }
        let entry = app.state::<Streams>().get(&id);
        let response = match entry {
            Some(e) => serve(&id, &e, &request).await,
            None => plain(StatusCode::NOT_FOUND, "not registered"),
        };
        responder.respond(response);
    });
}

fn id_of(request: &Request<Vec<u8>>) -> String {
    request.uri().path().trim_start_matches('/').to_string()
}

/// Reads "bytes=START-END" (END optional). Anything else means "from the start".
fn parse_range(value: Option<&str>) -> (u64, Option<u64>) {
    let Some(spec) = value.and_then(|v| v.strip_prefix("bytes=")) else {
        return (0, None);
    };
    let mut parts = spec.splitn(2, '-');
    let start = parts.next().and_then(|s| s.trim().parse().ok()).unwrap_or(0);
    let end = parts.next().and_then(|s| s.trim().parse().ok());
    (start, end)
}

async fn serve(id: &str, e: &Entry, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let range = request
        .headers()
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok());
    let (start, wanted_end) = parse_range(range);
    if start >= e.length {
        return Response::builder()
            .status(StatusCode::RANGE_NOT_SATISFIABLE)
            .header(header::CONTENT_RANGE, format!("bytes */{}", e.length))
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(Vec::new())
            .unwrap();
    }
    let last = e.length - 1;
    let end = wanted_end.unwrap_or(last).min(start + CHUNK - 1).min(last);

    let bytes = match fetch_range(e, start, end).await {
        Ok(b) if !b.is_empty() => b,
        Ok(_) => return plain(StatusCode::BAD_GATEWAY, "empty answer"),
        Err(msg) => {
            log(id, &format!("bytes {start}-{end}: {msg}"));
            // YouTube refused the link: it expired (after about 6 hours) or this
            // client is blocked partway. 410 tells the front end to get a link
            // from the next client and carry on from the same second.
            return if msg == "expired" {
                plain(StatusCode::GONE, "link expired")
            } else {
                plain(StatusCode::BAD_GATEWAY, "youtube refused")
            };
        }
    };
    let end = start + bytes.len() as u64 - 1;
    Response::builder()
        .status(StatusCode::PARTIAL_CONTENT)
        .header(header::CONTENT_TYPE, &e.mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{}", e.length))
        .header(header::CONTENT_LENGTH, bytes.len().to_string())
        .header(header::CACHE_CONTROL, "no-store")
        // The page (tauri.localhost) and stream.localhost are different origins;
        // this lets the Web Audio visualiser read the samples.
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::ACCESS_CONTROL_EXPOSE_HEADERS, "Content-Range, Content-Length")
        .body(bytes)
        .unwrap()
}

fn serve_file(path: &std::path::Path, mime: &str, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let Ok(length) = std::fs::metadata(path).map(|m| m.len()) else {
        return plain(StatusCode::NOT_FOUND, "missing file");
    };
    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
    let (start, wanted_end) = parse_range(range);
    if length == 0 || start >= length {
        return Response::builder()
            .status(StatusCode::RANGE_NOT_SATISFIABLE)
            .header(header::CONTENT_RANGE, format!("bytes */{length}"))
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(Vec::new())
            .unwrap();
    }
    let end = wanted_end.unwrap_or(length - 1).min(length - 1);
    let Ok(bytes) = crate::offline::read_range(path, start, end, CHUNK) else {
        return plain(StatusCode::INTERNAL_SERVER_ERROR, "read error");
    };
    let end = start + bytes.len() as u64 - 1;
    Response::builder()
        .status(StatusCode::PARTIAL_CONTENT)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{length}"))
        .header(header::CONTENT_LENGTH, bytes.len().to_string())
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::ACCESS_CONTROL_EXPOSE_HEADERS, "Content-Range, Content-Length")
        .body(bytes)
        .unwrap()
}

fn plain(status: StatusCode, msg: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "text/plain")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(msg.as_bytes().to_vec())
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranges() {
        assert_eq!(parse_range(Some("bytes=0-")), (0, None));
        assert_eq!(parse_range(Some("bytes=100-199")), (100, Some(199)));
        assert_eq!(parse_range(None), (0, None));
        assert_eq!(parse_range(Some("items=1-2")), (0, None));
    }

    #[test]
    fn serves_saved_file_ranges() {
        let p = std::env::temp_dir().join("kairos-serve-test.audio");
        std::fs::write(&p, vec![7u8; 5000]).unwrap();
        let req = Request::builder().uri("stream://localhost/abcdefghijk").header(header::RANGE, "bytes=100-").body(Vec::new()).unwrap();
        let r = serve_file(&p, "audio/webm", &req);
        assert_eq!(r.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(r.headers()[header::CONTENT_RANGE], "bytes 100-4999/5000");
        assert_eq!(r.body().len(), 4900);
        let req = Request::builder().uri("stream://localhost/abcdefghijk").header(header::RANGE, "bytes=9000-").body(Vec::new()).unwrap();
        assert_eq!(serve_file(&p, "audio/webm", &req).status(), StatusCode::RANGE_NOT_SATISFIABLE);
        let _ = std::fs::remove_file(p);
    }

    #[test]
    fn ids_and_urls() {
        assert!(valid_id("NJAv_7lHUIU"));
        assert!(!valid_id("../etc/pass"));
        assert!(valid_url("https://rr1---sn-abc.googlevideo.com/videoplayback?x=1"));
        assert!(!valid_url("http://rr1.googlevideo.com/videoplayback"));
        assert!(!valid_url("https://googlevideo.com.evil.example/x"));
        assert!(!valid_url("https://example.com/x"));
    }
}
