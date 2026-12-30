use super::Export;
use fetcher_service::Client;
use std::{fs, os::windows::fs::OpenOptionsExt};

#[test]
fn failed_replacement_keeps_the_existing_export_and_reports_it_unchanged() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("previous.json");
    let previous = br#"{"accountData":{"version":99,"pullHistory":{"future":true}}}"#;
    fs::write(&file, previous).unwrap();
    let export = Export::new(file.clone(), false);
    let mut client = Client::fake().unwrap();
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
    // Same login transitions as the pinned Fetcher finish probe.
    for (steps, reason) in [(6, "incomplete"), (11, "unverified"), (12, "empty")] {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("export.json");
        fs::write(&file, "old").unwrap();
        let export = Export::new(file.clone(), true);
        let mut client = Client::fake().unwrap();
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
fn gap_with_an_active_subscription_reports_missing_history_and_saves_verified_gear() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("export.json");
    let export = Export::new(file.clone(), true);
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    client.subscribe().unwrap();
    while client.poll_inventory().unwrap().is_some() {}
    client.request_account_data(Default::default()).unwrap();
    for _ in 0..10 {
        client.advance_synthetic().unwrap();
        while client.poll_inventory().unwrap().is_some() {}
    }
    let result = export.finish(client).unwrap();
    let data: serde_json::Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
    assert_eq!(data["characters"][0]["key"], "Miyabi");
    assert!(data.get("accountData").is_none());
    assert!(
        result.contains("before a gap") && result.contains("Pull history unavailable"),
        "{result}"
    );
}
