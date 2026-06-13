// Encore Tauri backend — two thin commands. All JXA generation lives in the
// TypeScript frontend (src/lib/jxa.ts); Rust only executes scripts and grabs
// window pixels, so the automation logic stays in one language.

use base64::Engine;
use std::io::Write;
use std::process::Command;
use std::time::Duration;
use wait_timeout::ChildExt;

/// Run a JXA (JavaScript for Automation) script via osascript and return its
/// stdout. The script drives the macOS accessibility tree through System
/// Events — the calling process needs the Accessibility permission.
#[tauri::command]
async fn run_jxa(script: String, timeout_ms: Option<u64>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut tmp = std::env::temp_dir();
        tmp.push(format!("encore-{}.js", std::process::id()));
        {
            let mut f = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
            f.write_all(script.as_bytes()).map_err(|e| e.to_string())?;
        }
        let mut child = Command::new("osascript")
            .args(["-l", "JavaScript", tmp.to_str().unwrap()])
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()
            .map_err(|e| e.to_string())?;
        let timeout = Duration::from_millis(timeout_ms.unwrap_or(120_000));
        let status = match child.wait_timeout(timeout).map_err(|e| e.to_string())? {
            Some(s) => s,
            None => {
                let _ = child.kill();
                let _ = std::fs::remove_file(&tmp);
                return Err("osascript timed out".into());
            }
        };
        let out = child.wait_with_output().map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&tmp);
        if status.success() {
            Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Capture a screen region with /usr/sbin/screencapture and return base64 PNG.
/// Needs the Screen Recording permission.
#[tauri::command]
async fn capture_region(x: i32, y: i32, w: i32, h: i32) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut tmp = std::env::temp_dir();
        tmp.push(format!("encore-shot-{}.png", std::process::id()));
        let status = Command::new("screencapture")
            .args(["-x", "-R", &format!("{x},{y},{w},{h}"), tmp.to_str().unwrap()])
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            return Err("screencapture failed — grant Screen Recording permission?".into());
        }
        let png = std::fs::read(&tmp).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&tmp);
        Ok(base64::engine::general_purpose::STANDARD.encode(png))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![run_jxa, capture_region])
        .run(tauri::generate_context!())
        .expect("error while running Encore");
}
