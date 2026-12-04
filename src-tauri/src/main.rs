#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod planner;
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

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            fs::create_dir_all(&dir)?;
            let path = dir.join("planner.sqlite3");
            planner::init(&Connection::open(&path)?)?;
            app.manage(path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![load_planner, save_planner, export_backup])
        .run(tauri::generate_context!())
        .expect("Could not start JSCHED");
}
