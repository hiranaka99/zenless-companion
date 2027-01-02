use super::Export;
use game_sync::Client;
use std::{fs, os::windows::fs::OpenOptionsExt};

#[test]
fn late_creation_wins_when_the_destination_was_absent() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    let export = Export::new(file.clone());
    let mut client = Client::synthetic();
    client.start().unwrap();
    let result = export
        .finish_with(client, || fs::write(&file, "competing").unwrap())
        .unwrap();
    assert_eq!(fs::read(file).unwrap(), b"competing");
    assert!(result.contains("Export skipped"), "{result}");
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn staging_never_bypasses_the_chosen_destinations_restrictions() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    fs::write(&file, "old").unwrap();
    for path in [
        "relative.json".into(),
        dir.path().join("export.json:alternate.json"),
        dir.path().join("bad.txt"),
        dir.path().join("COM¹.json"),
        dir.path().join("NUL .json"),
        dir.path().join("export.json. "),
        dir.path().join("export.json/."),
        dir.path().join("missing/../export.json"),
        dir.path().join("export.json/child.json"),
    ] {
        let export = Export::new(path.clone());
        let mut client = Client::synthetic();
        client.start().unwrap();
        let result = export.finish(client).unwrap();
        assert!(result.contains("Export failed"), "{path:?}: {result}");
    }
    assert_eq!(fs::read(file).unwrap(), b"old");
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn a_read_only_file_stays_unchanged() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    fs::write(&file, "old").unwrap();
    let original = file.metadata().unwrap().permissions();
    let mut readonly = original.clone();
    readonly.set_readonly(true);
    fs::set_permissions(&file, readonly).unwrap();
    let mut client = Client::synthetic();
    client.start().unwrap();
    let result = Export::new(file.clone()).finish(client).unwrap();
    fs::set_permissions(&file, original).unwrap();
    assert!(result.contains("Export failed"), "{result}");
    assert_eq!(fs::read(file).unwrap(), b"old");
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn links_to_an_export_or_its_parent_are_never_used_for_history() {
    use std::os::windows::fs::{symlink_dir, symlink_file};
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    fs::write(&file, "old").unwrap();
    let links = tempfile::tempdir().unwrap();
    let link = links.path().join("link.json");
    let folder = links.path().join("folder");
    // Standard accounts without Developer Mode cannot create the fixture.
    if let Err(error) = symlink_file(&file, &link) {
        if error.raw_os_error() == Some(1314) {
            return;
        }
        panic!("{error}");
    }
    symlink_dir(dir.path(), &folder).unwrap();
    for path in [link, folder.join("export.json")] {
        let export = Export::new(path);
        let mut client = Client::synthetic();
        client.start().unwrap();
        assert!(export.finish(client).unwrap().contains("Export failed"));
    }
    assert_eq!(fs::read(file).unwrap(), b"old");
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn late_writer_cannot_lose_either_the_original_or_its_competing_save() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    fs::write(&file, "original").unwrap();
    let export = Export::new(file.clone());
    let mut client = Client::synthetic();
    client.start().unwrap();
    let result = export
        .finish_with(client, || fs::write(&file, "competing").unwrap())
        .unwrap();
    assert_eq!(
        fs::read(dir.path().join("export-previous.json")).unwrap(),
        b"original"
    );
    assert_eq!(
        fs::read(dir.path().join("export-previous-2.json")).unwrap(),
        b"competing"
    );
    assert!(
        result.contains("competing") && result.contains("export-previous-2.json"),
        "{result}"
    );
}

#[test]
fn an_update_keeps_matching_pulls_and_numbered_copies() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    let earlier = dir.path().join("export-previous.json");
    fs::write(&earlier, "earlier").unwrap();
    let history = serde_json::json!({
        "channels": [{"type": 2, "readAt": 1740000000}],
        "pulls": [{"id": "7", "channelType": 2, "itemId": 1011, "rank": 3, "time": 1735000000}]
    });
    // The same obtained date as the synthetic account's Agent.
    let previous = serde_json::json!({"accountData": {
        "version": 1, "agents": [{"id": 1021, "obtainedAt": 1721000000}], "pullHistory": history
    }});
    fs::write(&file, previous.to_string()).unwrap();
    let mut client = Client::synthetic();
    client.start().unwrap();
    let result = Export::new(file.clone()).finish(client).unwrap();
    assert!(result.starts_with("Export saved"), "{result}");
    let saved: serde_json::Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    assert_eq!(saved["accountData"]["pullHistory"], history);
    assert_eq!(fs::read(earlier).unwrap(), b"earlier");
    assert!(dir.path().join("export-previous-2.json").is_file());
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 3);
}

#[test]
fn failed_replacement_keeps_the_existing_export_and_reports_it_unchanged() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("previous.json");
    let previous = br#"{"accountData":{"version":99,"pullHistory":{"future":true}}}"#;
    fs::write(&file, previous).unwrap();
    let export = Export::new(file.clone());
    let mut client = Client::synthetic();
    client.start().unwrap();
    // Let Fetcher read and protect the file, but simulate a filesystem
    // failure at the final rename by withholding FILE_SHARE_DELETE.
    let _reader = fs::File::options()
        .read(true)
        .share_mode(1)
        .open(&file)
        .unwrap();
    let result = export.finish(client).unwrap();
    assert_eq!(fs::read(&file).unwrap(), previous);
    assert_eq!(
        fs::read(dir.path().join("previous-previous.json")).unwrap(),
        previous
    );
    assert!(
        result.contains("Export failed") && result.contains("unchanged"),
        "{result}"
    );
}

#[test]
fn no_eligible_backup_explains_why_the_old_file_is_still_current() {
    for (steps, reason) in [(6, "incomplete"), (11, "unverified"), (12, "empty")] {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("export.json");
        fs::write(&file, "old").unwrap();
        let export = Export::new(file.clone());
        let mut client = Client::synthetic();
        client.start().unwrap();
        for _ in 0..steps {
            client.advance_synthetic().unwrap();
        }
        let result = export.finish(client).unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"old");
        assert!(
            result.contains("No eligible backup") && result.contains(reason),
            "{result}"
        );
    }
}

#[test]
fn gap_with_an_active_subscription_reports_missing_account_data_and_saves_verified_gear() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    let export = Export::new(file.clone());
    let mut client = Client::synthetic();
    client.start().unwrap();
    client.subscribe().unwrap();
    while client.poll_inventory().unwrap().is_some() {}
    client.request_account_data().unwrap();
    for _ in 0..10 {
        client.advance_synthetic().unwrap();
        while client.poll_inventory().unwrap().is_some() {}
    }
    let result = export.finish(client).unwrap();
    let data: serde_json::Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
    assert_eq!(data["characters"][0]["key"], "Miyabi");
    assert!(data.get("accountData").is_none());
    assert!(
        result.contains("before a gap") && result.contains("Account data unavailable"),
        "{result}"
    );
}
