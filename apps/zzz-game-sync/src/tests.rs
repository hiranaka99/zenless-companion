use super::{Client, Finish, NoBackup, PullStatus, RunStatus};

#[test]
fn player_can_observe_and_stop_repeated_runs() {
    let mut client = Client::synthetic();
    assert_eq!(client.status(), RunStatus::Idle);
    assert!(client.poll_inventory().unwrap().is_none());
    for _ in 0..2 {
        assert_eq!(client.start().unwrap(), RunStatus::Running);
        assert_eq!(client.start().unwrap(), RunStatus::Running);
        assert_eq!(client.status(), RunStatus::Running);
        client.stop();
        client.stop();
        assert_eq!(client.status(), RunStatus::Idle);
    }
}

#[test]
fn finish_never_falls_back_to_an_earlier_login() {
    let mut client = Client::synthetic();
    for (steps, reason) in [
        (6, NoBackup::Incomplete),
        (11, NoBackup::Unverifiable),
        (12, NoBackup::Empty),
    ] {
        client.start().unwrap();
        for _ in 0..steps {
            client.advance_synthetic().unwrap();
        }
        assert!(
            matches!(client.finish().unwrap(), Finish::Unavailable(actual) if actual == reason)
        );
        assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
    }
}

#[test]
fn finish_after_a_gap_offers_the_last_good_snapshot_only_as_a_backup() {
    use super::{
        Finish,
        inventory::{ServerMessage::*, SessionState},
    };
    let mut client = Client::synthetic();
    client.start().unwrap();
    for _ in 0..10 {
        client.advance_synthetic().unwrap();
    }
    client.subscribe().unwrap();
    assert!(matches!(client.poll_inventory().unwrap(), Some(Hello(_))));
    assert!(matches!(client.poll_inventory().unwrap(), Some(Lease(_))));
    assert!(
        matches!(client.poll_inventory().unwrap(), Some(Status(s)) if s.state == SessionState::OutOfDate)
    );
    assert!(client.poll_inventory().unwrap().is_none());
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no backup")
    };
    assert!(backup.before_gap());
    let snapshot = backup.snapshot();
    assert_eq!((snapshot.capture_session, snapshot.seq), (2, 2));
    assert_eq!(snapshot.agents[0].key, "Miyabi");
    assert_eq!(snapshot.agents[0].mindscape, 3);
}

#[test]
fn finish_saves_a_standalone_zod_file_and_protects_the_previous_export() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("gear.json");
    let previous = br#"{"accountData":{"version":99,"pullHistory":{"future":"unrecognized"}}}"#;
    std::fs::write(&path, previous).unwrap();
    let mut client = Client::synthetic();
    client.start().unwrap();
    for _ in 0..10 {
        client.advance_synthetic().unwrap();
    }
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no backup")
    };
    let copy = backup.save(&path).unwrap().unwrap();
    assert_eq!(std::fs::read(copy).unwrap(), previous);
    let file: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    assert_eq!(
        file,
        serde_json::json!({
            "format":"ZOD", "version":1, "source":"zzz-fetcher",
            "characters":[{"equippedEngine":"","id":"Miyabi","key":"Miyabi","specialty":"anomaly",
                "level":60,"promotion":5,"mindscape":3,"core":6,"basic":12,"special":12,
                "dodge":10,"chain":12,"assist":10}],
            "wengines":[{"id":"zzz_wengine_61","key":"HailstormShrine","level":60,"modification":5,
                "phase":1,"location":"Miyabi","lock":false}],
            "discs":[{"setKey":"BranchBladeSong","slotKey":"5","level":15,"rarity":"S",
                "mainStatKey":"ice_dmg_","location":"Miyabi","lock":false,"trash":false,
                "substats":[{"key":"crit_","upgrades":3},{"key":"crit_dmg_","upgrades":2},
                    {"key":"atk_","upgrades":2},{"key":"anomProf","upgrades":1}]}]
        })
    );
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 2);
}

#[test]
fn finish_rejects_unsafe_destinations_before_writing_files() {
    let dir = tempfile::tempdir().unwrap();
    let mut client = Client::synthetic();
    let path = dir.path().join("gear.json");
    std::fs::write(&path, "original").unwrap();
    for bad in [
        dir.path().join("gear.log"),
        dir.path().join("gear.json:stream.json"),
        dir.path().join("NUL.json"),
        dir.path()
            .join("..")
            .join(dir.path().file_name().unwrap())
            .join("gear.json"),
        dir.path().join("gear.json").join(""),
    ] {
        client.start().unwrap();
        let Finish::Backup(backup) = client.finish().unwrap() else {
            panic!("no backup")
        };
        assert_eq!(
            backup.save(&bad).unwrap_err().kind(),
            std::io::ErrorKind::InvalidInput
        );
    }
    assert_eq!(std::fs::read(path).unwrap(), b"original");
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn finish_reports_access_denied_without_changing_a_read_only_file() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("gear.json");
    std::fs::write(&path, "original").unwrap();
    let original = path.metadata().unwrap().permissions();
    let mut readonly = original.clone();
    readonly.set_readonly(true);
    std::fs::set_permissions(&path, readonly).unwrap();
    let mut client = Client::synthetic();
    client.start().unwrap();
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no backup")
    };
    let result = backup.save(&path);
    std::fs::set_permissions(&path, original).unwrap();
    assert_eq!(
        result.unwrap_err().kind(),
        std::io::ErrorKind::PermissionDenied
    );
    assert_eq!(std::fs::read(path).unwrap(), b"original");
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}

#[test]
fn finish_offers_the_current_verified_inventory_once_even_without_a_subscriber() {
    let mut client = Client::synthetic();
    client.start().unwrap();
    client.advance_synthetic().unwrap();
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no backup")
    };
    assert!(!backup.before_gap());
    assert_eq!(backup.snapshot().seq, 2);
    assert_eq!(backup.snapshot().discs[1].location, "Nekomata");
    assert_eq!(client.status(), RunStatus::Idle);
    assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
    client.start().unwrap();
    client.stop();
    assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
}

fn initial_snapshot(client: &mut Client) -> super::inventory::SnapshotMessage {
    use super::inventory::{AccountIdentity, LeaseRole, ServerMessage::*, SessionState};
    client.subscribe().unwrap();
    let Some(Hello(hello)) = client.poll_inventory().unwrap() else {
        panic!("missing hello")
    };
    client.subscribe().unwrap();
    let Some(Lease(lease)) = client.poll_inventory().unwrap() else {
        panic!("missing lease")
    };
    assert_eq!(lease.role, LeaseRole::Active);
    assert_eq!(lease.active_client_id.as_ref(), Some(&hello.client_id));
    assert_eq!(lease.run_id, hello.run_id);
    let Some(Status(status)) = client.poll_inventory().unwrap() else {
        panic!("missing status")
    };
    assert_eq!(status.state, SessionState::Ready);
    let Some(Snapshot(snapshot)) = client.poll_inventory().unwrap() else {
        panic!("missing snapshot")
    };
    assert_eq!(snapshot.run_id, hello.run_id);
    assert_eq!(status.latest_seq, Some(snapshot.seq));
    assert_eq!(snapshot.capture_session, 1);
    assert!(
        matches!(&snapshot.account, AccountIdentity::Verified(a) if a.id == "America:10000001")
    );
    assert_eq!(snapshot.discs[0].id, "disc:100");
    assert_eq!(snapshot.discs[1].id, "disc:101");
    assert_eq!(client.poll_inventory().unwrap(), None);
    snapshot
}

#[test]
fn account_data_is_advertised_and_requested_separately_from_gear() {
    use super::inventory::ServerMessage::*;
    let mut client = Client::synthetic();
    client.start().unwrap();
    client.subscribe().unwrap();
    let Some(Hello(hello)) = client.poll_inventory().unwrap() else {
        panic!("no hello")
    };
    assert!(hello.server_version.ends_with("+account-data"));
    assert!(matches!(client.poll_inventory().unwrap(), Some(Lease(_))));
    assert!(matches!(client.poll_inventory().unwrap(), Some(Status(_))));
    // Nobody has seen this login's gear yet.
    assert!(client.request_account_data().is_none());
    let Some(Snapshot(gear)) = client.poll_inventory().unwrap() else {
        panic!("no gear")
    };
    assert!(client.poll_inventory().unwrap().is_none());
    let message = client.request_account_data().unwrap();
    assert_eq!(message.run_id, gear.run_id);
    assert_eq!(message.capture_session, gear.capture_session);
    assert_eq!(message.account, gear.account);
    assert_eq!(message.data.items.as_ref().unwrap()[0].count, 16000);
    assert!(message.data.pull_history.is_none());
    client.advance_synthetic().unwrap();
    assert!(matches!(client.poll_inventory().unwrap(), Some(Delta(d)) if d.seq == 2));
}

#[test]
fn account_updates_retain_the_unchanged_sections() {
    let mut client = Client::synthetic();
    client.start().unwrap();
    initial_snapshot(&mut client);
    client.request_account_data().unwrap();
    client.advance_synthetic().unwrap();
    let updated = client.request_account_data().unwrap();
    assert_eq!(updated.data.items.unwrap()[0].count, 14400);
    assert_eq!(updated.data.bangboo.unwrap()[0].id, 54001);
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no gear")
    };
    let data = backup.account_data().unwrap();
    assert_eq!(data.updated_at, 1766000030);
    assert!(data.pull_history.is_none());
}

#[test]
fn pulls_arrive_only_when_asked_for() {
    let mut client = Client::synthetic();
    client.read_pull_history(true);
    client.start().unwrap();
    initial_snapshot(&mut client);
    assert_eq!(client.pull_history(), Some(PullStatus::Waiting));
    let before = client.request_account_data().unwrap();
    assert!(before.data.pull_history.is_none());
    client.advance_synthetic().unwrap();
    assert!(matches!(
        client.pull_history(),
        Some(PullStatus::Done { pulls: 2, .. })
    ));
    let after = client.request_account_data().unwrap();
    assert_eq!(after.data.pull_history.unwrap().pulls.len(), 2);
}

#[test]
fn account_data_stays_with_its_login() {
    let mut client = Client::synthetic();
    client.start().unwrap();
    initial_snapshot(&mut client);
    client.request_account_data().unwrap();
    for _ in 0..7 {
        client.advance_synthetic().unwrap();
    }
    // The subscriber has not yet seen the login change.
    assert!(client.request_account_data().is_none());
    while client.poll_inventory().unwrap().is_some() {}
    let next = client.request_account_data().unwrap();
    assert_eq!(next.capture_session, 2);
    assert_eq!(next.data.inter_knot_level, Some(42));
    assert!(next.data.items.is_none());
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no gear")
    };
    assert_eq!(backup.snapshot().capture_session, 2);
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("partial.json");
    backup.save(&path).unwrap();
    let file: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    assert_eq!(
        file["accountData"],
        serde_json::json!({
            "version":1,"gameVersion":"3.4","updatedAt":1766000060,"interKnotLevel":42
        })
    );
    assert_eq!(file["characters"][0]["key"], "Miyabi");
}

#[test]
fn finish_rechecks_the_login_even_when_the_subscriber_missed_the_switch() {
    let mut client = Client::synthetic();
    client.start().unwrap();
    initial_snapshot(&mut client);
    client.request_account_data().unwrap();
    for _ in 0..7 {
        client.advance_synthetic().unwrap();
    }
    let Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no gear")
    };
    assert_eq!(backup.snapshot().capture_session, 2);
    assert!(backup.account_data().is_none());
}

#[test]
fn an_export_keeps_only_saved_pulls_with_matching_agent_dates() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("export.json");
    let history = serde_json::json!({
        "channels":[{"type":2,"readAt":1740000000}],
        "pulls":[{"id":"7","channelType":2,"itemId":1011,"rank":3,"time":1735000000}]
    });
    for (date, same) in [(1721000000, true), (1721000001, false)] {
        let previous = serde_json::json!({"accountData":{
            "version":1,"agents":[{"id":1021,"obtainedAt":date}],"pullHistory":history
        }})
        .to_string();
        std::fs::write(&path, &previous).unwrap();
        let mut client = Client::synthetic();
        client.start().unwrap();
        initial_snapshot(&mut client);
        client.request_account_data().unwrap();
        let Finish::Backup(backup) = client.finish().unwrap() else {
            panic!("no gear")
        };
        let copy = backup.save(&path).unwrap().unwrap();
        assert_eq!(std::fs::read_to_string(copy).unwrap(), previous);
        let file: serde_json::Value =
            serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(
            file["accountData"].get("pullHistory"),
            same.then_some(&history)
        );
    }
}

#[test]
fn a_subscription_is_independent_of_run_control() {
    let mut client = Client::synthetic();
    assert!(client.subscribe().is_err());
    client.start().unwrap();
    let first = initial_snapshot(&mut client);
    client.unsubscribe();
    client.unsubscribe();
    assert_eq!(client.status(), RunStatus::Running);
    assert_eq!(initial_snapshot(&mut client), first);
    client.stop();
    assert!(client.poll_inventory().unwrap().is_none());
    client.start().unwrap();
    assert_ne!(initial_snapshot(&mut client).run_id, first.run_id);
}

#[test]
fn resubscription_catches_up_and_a_new_login_retires_the_first_account() {
    use super::inventory::{AccountIdentity, ServerMessage::*, SessionState};
    let mut client = Client::synthetic();
    client.start().unwrap();
    let first = initial_snapshot(&mut client);
    client.advance_synthetic().unwrap();
    assert!(
        matches!(client.poll_inventory().unwrap(), Some(Delta(d)) if d.base_seq == 1 && d.seq == 2 && d.discs.upsert[1].location == "Nekomata")
    );
    client.unsubscribe();
    client.advance_synthetic().unwrap();
    let caught_up = initial_snapshot(&mut client);
    assert_eq!(caught_up.seq, 3);
    assert_eq!(caught_up.discs[2].location, "");
    assert_eq!(caught_up.wengines[1].location, "Nekomata");
    for seq in 4..=6 {
        client.advance_synthetic().unwrap();
        assert!(
            matches!(client.poll_inventory().unwrap(), Some(Delta(d)) if d.seq == seq && d.base_seq == seq-1)
        );
    }
    client.advance_synthetic().unwrap();
    assert!(
        matches!(client.poll_inventory().unwrap(), Some(Status(s)) if s.state == SessionState::CapturingInitialInventory && s.capture_session == 2)
    );
    client.advance_synthetic().unwrap();
    assert!(
        matches!(client.poll_inventory().unwrap(), Some(Status(s)) if s.state == SessionState::Ready && s.capture_session == 2)
    );
    let Some(Snapshot(new)) = client.poll_inventory().unwrap() else {
        panic!("missing replacement snapshot")
    };
    assert_eq!(new.run_id, first.run_id);
    assert_eq!((new.capture_session, new.seq), (2, 1));
    assert!(matches!(new.account, AccountIdentity::Verified(a) if a.id == "Europe:20000002"));
    client.advance_synthetic().unwrap();
    assert!(
        matches!(client.poll_inventory().unwrap(), Some(Delta(d)) if d.capture_session == 2 && d.seq == 2)
    );
    client.advance_synthetic().unwrap(); // delayed first-login event
    assert_eq!(client.poll_inventory().unwrap(), None);
}

#[test]
fn a_slow_subscriber_gets_a_current_large_snapshot_instead_of_a_partial_queue() {
    use super::inventory::ServerMessage::*;
    let mut client = Client::synthetic();
    client.start_large();
    let initial = initial_snapshot(&mut client);
    assert_eq!(initial.discs.len(), 4100);
    for _ in 0..5 {
        client.advance_synthetic().unwrap();
    }
    assert!(matches!(client.poll_inventory().unwrap(), Some(Status(s)) if s.latest_seq == Some(6)));
    let Some(Snapshot(fresh)) = client.poll_inventory().unwrap() else {
        panic!("missing resync")
    };
    assert_eq!(fresh.seq, 6);
    assert_eq!(fresh.discs.len(), 4098);
    assert_eq!(fresh.wengines[1].level, 60);
    assert_eq!(fresh.agents[1].level, 60);
    assert!(client.poll_inventory().unwrap().is_none());
}
