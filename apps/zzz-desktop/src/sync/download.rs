use super::export::pick;
use std::{io, path::Path};
use tauri::WebviewWindow;
use tempfile::NamedTempFile;
use windows_sys::core::w;

/// Saves a download from the page where the player chooses. False if they
/// cancel. The page suggests a name but never learns the choice.
#[tauri::command]
pub(super) async fn save_json(
    window: WebviewWindow,
    name: String,
    json: String,
) -> Result<bool, ()> {
    let (send, receive) = futures_channel::oneshot::channel();
    let main = window.clone();
    window
        .run_on_main_thread(move || {
            let filter = w!("JSON (*.json)\0*.json\0");
            let _ = send.send(pick(&main, w!("Save file"), filter, &file_name(&name)));
        })
        .map_err(|_| ())?;
    let Some(path) = receive.await.map_err(|_| ())? else {
        return Ok(false);
    };
    write(&path, &json).map(|()| true).map_err(|_| ())
}

/// Windows shows no dialog for a suggestion that cannot be a file name.
fn file_name(name: &str) -> String {
    name.chars()
        .take(200)
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect()
}

/// Replaces an existing file only once the new one is complete.
fn write(path: &Path, json: &str) -> io::Result<()> {
    let folder = path.parent().ok_or(io::ErrorKind::NotFound)?;
    let mut file = NamedTempFile::new_in(folder)?;
    io::Write::write_all(&mut file, json.as_bytes())?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn suggestions_are_valid_file_names() {
        assert_eq!(file_name("Main_2026.json"), "Main_2026.json");
        assert_eq!(file_name("..\\a/b:c*?\n\0.json"), ".._a_b_c____.json");
        assert_eq!(file_name(&"é".repeat(300)).chars().count(), 200);
    }

    #[test]
    fn a_failed_save_leaves_nothing_and_a_good_one_replaces() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("backup.json");
        write(&path, "old").unwrap();
        write(&path, "new").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        // A folder in the way.
        let taken = folder.path().join("taken.json");
        fs::create_dir(&taken).unwrap();
        assert!(write(&taken, "x").is_err());
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 2);
    }
}
