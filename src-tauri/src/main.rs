#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Component, Path, PathBuf};

const MAX_READ_CHUNK_BYTES: usize = 16 * 1024 * 1024; // 16 MB per IPC chunk
const MAX_WRITE_FILE_BYTES: usize = 256 * 1024 * 1024; // 256 MB hard ceiling

const ALLOWED_EXTENSIONS: &[&str] = &[
    "pmd",
    "pmaster",
    "pmdroplet",
    "psd",
    "exr",
    "hdr",
    "tif",
    "tiff",
    "dng",
    "cr2",
    "nef",
    "arw",
    "raf",
    "orf",
    "png",
    "jpg",
    "jpeg",
    "webp",
    "svg",
    "apng",
    "gif",
    "webm",
    "mp4",
    "pdf",
    "cube",
    "icc",
    "icm",
    "abr",
    "pat",
];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeFileMetadata {
    name: String,
    path: String,
    size_bytes: u64,
    extension: String,
    readonly: bool,
}

fn validate_studio_path(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err("Invalid empty or malformed file path.".to_string());
    }
    let path = PathBuf::from(trimmed);
    for component in path.components() {
        if matches!(component, Component::ParentDir) {
            return Err("Parent directory traversal ('..') is not permitted.".to_string());
        }
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    if !ALLOWED_EXTENSIONS.contains(&ext.as_str()) {
        return Err(format!("Unsupported file extension '.{}'.", ext));
    }
    Ok(path)
}

#[tauri::command]
fn inspect_native_image_file(path: String) -> Result<NativeFileMetadata, String> {
    let validated = validate_studio_path(&path)?;
    let canonical = fs::canonicalize(&validated)
        .map_err(|e| format!("Failed to locate file: {}", e))?;
    let meta = fs::metadata(&canonical)
        .map_err(|e| format!("Failed to inspect file metadata: {}", e))?;
    if !meta.is_file() {
        return Err("Target path is not a regular file.".to_string());
    }
    let name = canonical
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("image")
        .to_string();
    let extension = canonical
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    Ok(NativeFileMetadata {
        name,
        path: canonical.to_string_lossy().to_string(),
        size_bytes: meta.len(),
        extension,
        readonly: meta.permissions().readonly(),
    })
}

#[tauri::command]
fn stream_read_binary_chunk(path: String, offset: u64, length: u32) -> Result<Vec<u8>, String> {
    let validated = validate_studio_path(&path)?;
    let canonical = fs::canonicalize(&validated)
        .map_err(|e| format!("Failed to open file: {}", e))?;
    let meta = fs::metadata(&canonical)
        .map_err(|e| format!("Failed to stat file: {}", e))?;
    if !meta.is_file() {
        return Err("Target path is not a regular file.".to_string());
    }
    let file_len = meta.len();
    if offset >= file_len {
        return Ok(Vec::new());
    }
    let capped_len = (length as usize).min(MAX_READ_CHUNK_BYTES);
    let remaining = (file_len - offset) as usize;
    let to_read = capped_len.min(remaining);

    let mut file = File::open(&canonical)
        .map_err(|e| format!("Unable to open file for chunked read: {}", e))?;
    file.seek(SeekFrom::Start(offset))
        .map_err(|e| format!("Seek failed: {}", e))?;
    let mut buf = vec![0u8; to_read];
    file.read_exact(&mut buf)
        .map_err(|e| format!("Chunk read failed: {}", e))?;
    Ok(buf)
}

#[tauri::command]
fn save_native_binary_file(path: String, data: Vec<u8>) -> Result<u64, String> {
    if data.len() > MAX_WRITE_FILE_BYTES {
        return Err("Output file exceeds 256 MB safety write limit.".to_string());
    }
    let validated = validate_studio_path(&path)?;
    let parent = validated.parent().unwrap_or_else(|| Path::new("."));
    if !parent.exists() {
        return Err("Destination folder does not exist.".to_string());
    }
    let file_name = validated
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Missing output file name.".to_string())?;
    let tmp_path = parent.join(format!(".{}.pmtmp", file_name));

    {
        let mut tmp_file = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .open(&tmp_path)
            .map_err(|e| format!("Failed to create temporary output file: {}", e))?;
        tmp_file
            .write_all(&data)
            .map_err(|e| format!("Failed writing binary data: {}", e))?;
        tmp_file
            .sync_all()
            .map_err(|e| format!("Failed flushing output file: {}", e))?;
    }

    if let Err(rename_err) = fs::rename(&tmp_path, &validated) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Failed finalizing output file: {}", rename_err));
    }
    Ok(data.len() as u64)
}

#[tauri::command]
fn get_launch_file_paths() -> Vec<String> {
    std::env::args()
        .skip(1)
        .filter_map(|arg| {
            let validated = validate_studio_path(&arg).ok()?;
            let canonical = fs::canonicalize(&validated).ok()?;
            let meta = fs::metadata(&canonical).ok()?;
            if meta.is_file() {
                Some(canonical.to_string_lossy().to_string())
            } else {
                None
            }
        })
        .take(4)
        .collect()
}

fn sanitize_panel_window_label(panel_id: &str) -> Result<String, String> {
    let cleaned: String = panel_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if cleaned.is_empty() || cleaned.len() > 48 {
        return Err("Invalid detached panel identifier.".to_string());
    }
    Ok(format!("pm-panel-{}", cleaned))
}

#[tauri::command]
fn open_detached_panel_window(
    app: tauri::AppHandle,
    panel_id: String,
    title: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<bool, String> {
    use tauri::Manager;
    let label = sanitize_panel_window_label(&panel_id)?;
    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.set_focus();
        return Ok(true);
    }
    let url = tauri::WebviewUrl::App(format!("/?detachedPanel={}", panel_id).into());
    tauri::WebviewWindowBuilder::new(&app, label, url)
        .title(if title.trim().is_empty() { "Studio Panel" } else { title.trim() })
        .position(x.max(0.0), y.max(0.0))
        .inner_size(width.clamp(240.0, 1920.0), height.clamp(240.0, 1440.0))
        .resizable(true)
        .build()
        .map_err(|e| format!("Failed to open detached panel window: {}", e))?;
    Ok(true)
}

#[tauri::command]
fn close_detached_panel_window(app: tauri::AppHandle, panel_id: String) -> Result<bool, String> {
    use tauri::Manager;
    let label = sanitize_panel_window_label(&panel_id)?;
    if let Some(existing) = app.get_webview_window(&label) {
        existing
            .close()
            .map_err(|e| format!("Failed to close detached panel window: {}", e))?;
        return Ok(true);
    }
    Ok(false)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            inspect_native_image_file,
            stream_read_binary_chunk,
            save_native_binary_file,
            get_launch_file_paths,
            open_detached_panel_window,
            close_detached_panel_window
        ])
        .run(tauri::generate_context!())
        .expect("error while running PHOTO MASTER desktop application");
}
