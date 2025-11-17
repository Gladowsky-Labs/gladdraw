use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Serialize, Deserialize)]
struct FileItem {
    name: String,
    path: String,
    is_directory: bool,
    modified: u64,
}

#[tauri::command]
fn list_files(path: String) -> Result<Vec<FileItem>, String> {
    let dir_path = if path.is_empty() {
        std::env::current_dir().map_err(|e| e.to_string())?
    } else {
        PathBuf::from(&path)
    };

    let entries = fs::read_dir(dir_path).map_err(|e| e.to_string())?;

    let mut files = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let metadata = entry.metadata().map_err(|e| e.to_string())?;
        let modified = metadata
            .modified()
            .map_err(|e| e.to_string())?
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs();

        files.push(FileItem {
            name: entry.file_name().to_string_lossy().to_string(),
            path: entry.path().to_string_lossy().to_string(),
            is_directory: metadata.is_dir(),
            modified,
        });
    }

    Ok(files)
}

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_file(path: String) -> Result<(), String> {
    fs::write(&path, "{}").map_err(|e| e.to_string())
}

#[tauri::command]
fn save_file(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_file(path: String) -> Result<(), String> {
    fs::remove_file(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn rename_file(old_path: String, new_path: String) -> Result<(), String> {
    fs::rename(&old_path, &new_path).map_err(|e| e.to_string())
}

#[tauri::command]
fn duplicate_file(path: String) -> Result<String, String> {
    let source_path = PathBuf::from(&path);
    let file_name = source_path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or("Invalid file name")?;
    let extension = source_path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("");

    let parent = source_path
        .parent()
        .ok_or("Invalid parent directory")?;

    // Find a unique name
    let mut counter = 1;
    let mut new_path;
    loop {
        let new_name = if extension.is_empty() {
            format!("{}-copy-{}", file_name, counter)
        } else {
            format!("{}-copy-{}.{}", file_name, counter, extension)
        };
        new_path = parent.join(new_name);
        if !new_path.exists() {
            break;
        }
        counter += 1;
    }

    fs::copy(&path, &new_path).map_err(|e| e.to_string())?;
    Ok(new_path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            list_files,
            read_file,
            create_file,
            save_file,
            delete_file,
            rename_file,
            duplicate_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
