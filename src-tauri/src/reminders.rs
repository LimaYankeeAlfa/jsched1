use serde_json::Value;
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};

#[tauri::command]
pub async fn schedule_reminders(items: Vec<Value>) -> Result<(),String> {
    tauri::async_runtime::spawn_blocking(move || {
        let script = include_str!("alarms.ps1");
        let mut child = Command::new("powershell.exe")
            .args(["-NoLogo","-NoProfile","-NonInteractive","-Command",script])
            .creation_flags(0x08000000)
            .stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped())
            .spawn().map_err(|e|e.to_string())?;
        // ASCII JSON avoids the legacy Windows console code page for class titles.
        let json=serde_json::to_string(&items).map_err(|e|e.to_string())?;
        let mut bytes=String::new();
        for ch in json.chars() {
            if ch.is_ascii(){bytes.push(ch)} else {
                for unit in ch.encode_utf16(&mut [0u16;2]) {bytes.push_str(&format!("\\u{:04x}",*unit));}
            }
        }
        child.stdin.take().ok_or("Missing input pipe")?.write_all(bytes.as_bytes()).map_err(|e|e.to_string())?;
        let result=child.wait_with_output().map_err(|e|e.to_string())?;
        if result.status.success(){Ok(())}else{Err(String::from_utf8_lossy(&result.stderr).into_owned())}
    }).await.map_err(|e|e.to_string())?
}
