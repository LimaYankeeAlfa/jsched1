#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod planner;
mod reminders;
mod manual;
use tauri::Emitter;
use rusqlite::Connection;
use serde_json::Value;
use std::{fs, io::Write, path::PathBuf, time::{SystemTime, UNIX_EPOCH}};
use tauri::{Manager, State};

#[tauri::command]
fn load_planner(path: State<'_, PathBuf>) -> Result<Option<Value>, String> {
    planner::load(&Connection::open(path.inner()).map_err(|e| e.to_string())?)
}

#[tauri::command]
fn save_planner(path: State<'_, PathBuf>, planner: Value) -> Result<(), String> {
    let mut db = Connection::open(path.inner()).map_err(|e| e.to_string())?;
    planner::save(&mut db, &planner)
}

#[tauri::command]
fn export_backup(app: tauri::AppHandle, data: String) -> Result<String, String> {
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
    let path = dir.join(format!("JSCHED-{stamp}.json"));
    let mut file = fs::OpenOptions::new().create_new(true).write(true).open(&path).map_err(|e| e.to_string())?;
    if let Err(error) = file.write_all(data.as_bytes()).and_then(|_| file.sync_all()) {
        drop(file);
        let _ = fs::remove_file(&path);
        return Err(error.to_string());
    }
    Ok(path.display().to_string())
}

fn reminder_target(args: impl Iterator<Item=String>) -> Option<String> {
    args.filter_map(|s|s.strip_prefix("jsched://meeting/").map(str::to_owned))
        .find(|id|id.len()<=100 && !id.is_empty() && id.bytes().all(|c|c.is_ascii_alphanumeric()||c==b'-'||c==b'_'))
}
#[tauri::command]
fn launch_target() -> Option<String> { reminder_target(std::env::args()) }

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app,args,_| {
            if let Some(window)=app.get_webview_window("main") {let _=window.unminimize();let _=window.set_focus();}
            if let Some(id)=reminder_target(args.into_iter()){let _=app.emit("open-meeting",id);}
        }))
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            fs::create_dir_all(&dir)?;
            let path = dir.join("planner.sqlite3");
            planner::init(&Connection::open(&path)?)?;
            app.manage(path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![load_planner, save_planner, export_backup, reminders::schedule_reminders, launch_target, manual::manual_start, manual::manual_answer, manual::manual_stop])
        .run(tauri::generate_context!())
        .expect("Could not start JSCHED");
}
