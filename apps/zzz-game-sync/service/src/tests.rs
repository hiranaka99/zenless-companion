use super::{Client, RunStatus, host};
use std::process::{self, Command};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

fn current_sid() -> String {
    let output = Command::new("whoami.exe")
        .args(["/user", "/fo", "csv", "/nh"])
        .output()
        .unwrap();
    assert!(output.status.success());
    String::from_utf8_lossy(&output.stdout)
        .rsplit(',')
        .next()
        .unwrap()
        .trim()
        .trim_matches('"')
        .to_owned()
}

fn with_service(case: &str, sid: &str, check: impl FnOnce(&str)) {
    let name = format!(r"\\.\pipe\FetcherTest-{}-{case}", process::id());
    let server = host::Server::isolated(&name, sid).unwrap();
    let (shutdown, stop) = mpsc::channel();
    let worker = thread::spawn(move || server.serve(stop, Duration::from_secs(60)).unwrap());
    check(&name);
    shutdown.send(()).unwrap();
    worker.join().unwrap();
}

#[test]
#[ignore = "requires a sole interactive local console on Windows 11"]
fn sole_console_player_can_start_a_run() {
    let name = format!(r"\\.\pipe\FetcherConsoleTest-{}", process::id());
    let server = host::Server::bind(&name, &current_sid()).unwrap();
    let (shutdown, stop) = mpsc::channel();
    let worker = thread::spawn(move || server.serve(stop, Duration::from_secs(60)).unwrap());
    let mut client = Client::open(&name, process::id()).unwrap();
    assert_eq!(client.start().unwrap(), RunStatus::Running);
    thread::sleep(Duration::from_millis(300));
    assert_eq!(client.stop().unwrap(), RunStatus::Idle);
    shutdown.send(()).unwrap();
    worker.join().unwrap();
}

#[test]
fn startup_is_idle_until_the_player_explicitly_starts_a_run() {
    with_service("idle", &current_sid(), |name| {
        let mut client = Client::open(name, process::id()).unwrap();
        assert_eq!(client.status().unwrap(), RunStatus::Idle);
    });
}

#[test]
fn player_can_observe_and_stop_repeated_synthetic_runs() {
    with_service("runs", &current_sid(), |name| {
        let mut client = Client::open(name, process::id()).unwrap();
        for _ in 0..2 {
            assert_eq!(client.start().unwrap(), RunStatus::Running);
            assert_eq!(client.start().unwrap(), RunStatus::Running);
            assert_eq!(client.status().unwrap(), RunStatus::Running);
            assert_eq!(client.stop().unwrap(), RunStatus::Idle);
            assert_eq!(client.stop().unwrap(), RunStatus::Idle);
            assert_eq!(client.status().unwrap(), RunStatus::Idle);
        }
    });
}

#[test]
fn a_run_survives_a_pause_between_controls() {
    with_service("pause", &current_sid(), |name| {
        let mut client = Client::open(name, process::id()).unwrap();
        assert_eq!(client.start().unwrap(), RunStatus::Running);
        thread::sleep(Duration::from_millis(250));
        assert_eq!(client.status().unwrap(), RunStatus::Running);
        assert_eq!(client.stop().unwrap(), RunStatus::Idle);
    });
}

#[test]
fn a_silent_controller_loses_its_run_and_cannot_resume() {
    with_service("suspend", &current_sid(), |name| {
        let mut old = Client::open(name, process::id()).unwrap();
        assert_eq!(old.start().unwrap(), RunStatus::Running);
        old.subscribe().unwrap();
        thread::sleep(Duration::from_secs(11));
        assert!(old.status().is_err());
        assert!(old.poll_inventory().is_err());
        let mut fresh = Client::open(name, process::id()).unwrap();
        assert_eq!(fresh.status().unwrap(), RunStatus::Idle);
        assert!(fresh.poll_inventory().unwrap().is_none());
        assert_eq!(fresh.start().unwrap(), RunStatus::Running);
    });
}

#[test]
fn an_unenrolled_user_cannot_open_run_controls() {
    // Nobody's token contains the null SID.
    with_service("denied", "S-1-0-0", |name| {
        assert_eq!(
            Client::open(name, process::id()).err().unwrap().kind(),
            std::io::ErrorKind::PermissionDenied
        );
    });
}

#[test]
fn a_local_server_outside_the_expected_process_is_rejected() {
    with_service("fake", &current_sid(), |name| {
        let error = Client::open(name, process::id().wrapping_add(1))
            .err()
            .unwrap();
        assert_eq!(error.kind(), std::io::ErrorKind::PermissionDenied);
    });
}

#[test]
fn a_pipe_grant_via_group_membership_is_not_player_enrollment() {
    // Everyone can open this test pipe. No user's TokenUser is Everyone.
    with_service("wrong-user", "S-1-1-0", |name| {
        assert!(Client::open(name, process::id()).is_err());
    });
}

#[test]
fn the_player_cannot_take_ownership_or_change_attributes() {
    use std::{fs::OpenOptions, os::windows::fs::OpenOptionsExt};
    use windows_sys::Win32::Storage::FileSystem::{FILE_WRITE_ATTRIBUTES, WRITE_OWNER};
    // The test user owns this pipe. Only the installed probe can check
    // that the player lacks an owner's implicit WRITE_DAC.
    with_service("least-rights", &current_sid(), |name| {
        for right in [FILE_WRITE_ATTRIBUTES, WRITE_OWNER] {
            let error = OpenOptions::new()
                .access_mode(right)
                .open(name)
                .err()
                .unwrap_or_else(|| panic!("granted {right:#x}"));
            assert_eq!(error.kind(), std::io::ErrorKind::PermissionDenied);
        }
    });
}

#[test]
fn a_controller_may_only_offer_identification() {
    use std::{fs::OpenOptions, io::Read, os::windows::fs::OpenOptionsExt};
    use windows_sys::Win32::Storage::FileSystem::SECURITY_IMPERSONATION;

    with_service("excessive", &current_sid(), |name| {
        let mut pipe = OpenOptions::new()
            .access_mode(super::PIPE_RIGHTS)
            .security_qos_flags(SECURITY_IMPERSONATION)
            .open(name)
            .unwrap();
        let hello = super::wire::HELLO;
        let mut frame = u32::try_from(hello.len()).unwrap().to_le_bytes().to_vec();
        frame.extend(hello);
        std::io::Write::write_all(&mut pipe, &frame).unwrap();
        assert!(pipe.read_exact(&mut [0]).is_err());
    });
}

#[test]
fn reconnecting_after_a_run_gets_a_fresh_idle_controller() {
    with_service("again", &current_sid(), |name| {
        let mut client = Client::open(name, process::id()).unwrap();
        client.start().unwrap();
        drop(client);
        let mut next = Client::open(name, process::id()).unwrap();
        assert_eq!(next.status().unwrap(), RunStatus::Idle);
        assert!(matches!(next.finish().unwrap(), super::Finish::AlreadyIdle));
    });
}

#[test]
fn finish_never_falls_back_to_an_earlier_login() {
    use super::{Finish, NoBackup};
    let mut client = Client::fake().unwrap();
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
    let mut client = Client::fake().unwrap();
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
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    for _ in 0..10 {
        client.advance_synthetic().unwrap();
    }
    let super::Finish::Backup(backup) = client.finish().unwrap() else {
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
    let mut client = Client::fake().unwrap();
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
        let super::Finish::Backup(backup) = client.finish().unwrap() else {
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
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    let super::Finish::Backup(backup) = client.finish().unwrap() else {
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
    use super::Finish;
    with_service("finish", &current_sid(), |name| {
        for mut client in [
            Client::fake().unwrap(),
            Client::open(name, process::id()).unwrap(),
        ] {
            client.start().unwrap();
            client.advance_synthetic().unwrap();
            let Finish::Backup(backup) = client.finish().unwrap() else {
                panic!("no backup")
            };
            assert!(!backup.before_gap());
            assert_eq!(backup.snapshot().seq, 2);
            assert_eq!(backup.snapshot().discs[1].location, "Nekomata");
            assert_eq!(client.status().unwrap(), RunStatus::Idle);
            assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
            client.start().unwrap();
            client.stop().unwrap();
            assert!(matches!(client.finish().unwrap(), Finish::AlreadyIdle));
        }
    });
}

#[test]
fn an_idle_service_releases_the_endpoint_without_a_run() {
    let name = format!(r"\\.\pipe\FetcherTest-{}-timeout", process::id());
    let server = host::Server::isolated(&name, &current_sid()).unwrap();
    let (_shutdown, stop) = mpsc::channel();
    let (done, ended) = mpsc::channel();
    let worker = thread::spawn(move || {
        server.serve(stop, Duration::from_millis(100)).unwrap();
        done.send(()).unwrap();
    });
    ended.recv_timeout(Duration::from_secs(3)).unwrap();
    assert_eq!(
        Client::open(&name, process::id()).err().unwrap().kind(),
        std::io::ErrorKind::NotFound
    );
    worker.join().unwrap();
}

#[test]
fn stopping_the_service_ends_the_active_run() {
    let name = format!(r"\\.\pipe\FetcherTest-{}-stop", process::id());
    let server = host::Server::isolated(&name, &current_sid()).unwrap();
    let (shutdown, stop) = mpsc::channel();
    let worker = thread::spawn(move || server.serve(stop, Duration::from_secs(60)).unwrap());
    let mut client = Client::open(&name, process::id()).unwrap();
    assert_eq!(client.start().unwrap(), RunStatus::Running);
    shutdown.send(()).unwrap();
    worker.join().unwrap();
    assert!(client.status().is_err());
    drop(client);
    assert_eq!(
        Client::open(&name, process::id()).err().unwrap().kind(),
        std::io::ErrorKind::NotFound
    );
}

fn examples() -> serde_json::Value {
    serde_json::from_str(include_str!("../../control/examples.json")).unwrap()
}

fn raw_client(name: &str) -> std::fs::File {
    use std::os::windows::fs::OpenOptionsExt;
    use windows_sys::Win32::Storage::FileSystem::{
        SECURITY_CONTEXT_TRACKING, SECURITY_IDENTIFICATION,
    };
    std::fs::OpenOptions::new()
        .access_mode(super::PIPE_RIGHTS)
        .security_qos_flags(SECURITY_CONTEXT_TRACKING | SECURITY_IDENTIFICATION)
        .open(name)
        .unwrap()
}

fn send(pipe: &mut std::fs::File, request: &str) {
    use std::io::Write;
    pipe.write_all(&u32::try_from(request.len()).unwrap().to_le_bytes())
        .unwrap();
    pipe.write_all(request.as_bytes()).unwrap();
}

fn check_reply(pipe: &mut std::fs::File, expected: &str) {
    use std::io::Read;
    let mut prefix = [0; 4];
    pipe.read_exact(&mut prefix).unwrap();
    let len = u32::from_le_bytes(prefix) as usize;
    assert!((1..=2_097_152).contains(&len));
    let mut bytes = vec![0; len];
    pipe.read_exact(&mut bytes).unwrap();
    if bytes.starts_with(b"{") {
        let msg: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(msg["type"], expected);
    } else {
        assert_eq!(bytes, expected.as_bytes());
    }
}

fn handshake(name: &str) -> std::fs::File {
    let mut pipe = raw_client(name);
    let example = examples();
    send(&mut pipe, example["handshake"][0].as_str().unwrap());
    check_reply(&mut pipe, example["handshake"][1].as_str().unwrap());
    pipe
}

#[test]
fn managed_client_rejects_an_incompatible_service_before_start() {
    // After an interrupted upgrade either side may still be the older one.
    // The scripted peer accepts only HELLO. Any further command fails the test.
    for reply in [
        "INCOMPATIBLE",
        "WELCOME 1 0.4.0 synthetic inventory-v1 finish-v1",
        "WELCOME 1 0.6.0 synthetic inventory-v1 finish-v1 real-runs-v1",
        "WELCOME 1 0.5.0 synthetic inventory-v1",
    ] {
        let endpoint = super::Endpoint::Scripted(
            [(
                "HELLO 1 0.5.0 synthetic inventory-v1 finish-v1",
                reply.as_bytes().to_vec(),
            )]
            .into(),
        );
        assert!(matches!(
            Client::negotiate(endpoint),
            Err(error) if error.kind() == std::io::ErrorKind::Unsupported
        ));
    }
}

#[test]
fn start_requires_the_pinned_client_and_inventory_capability() {
    for (i, request) in examples()["incompatible"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        with_service(&format!("negotiation-{i}"), &current_sid(), |name| {
            let mut pipe = raw_client(name);
            send(&mut pipe, request.as_str().unwrap());
            check_reply(&mut pipe, "INCOMPATIBLE");
            send(&mut pipe, "START");
            assert_disconnected(pipe, name);
        });
    }
}

fn assert_disconnected(mut pipe: std::fs::File, name: &str) {
    use std::io::Read;
    let mut reply = [0];
    assert!(pipe.read_exact(&mut reply).is_err());
    let mut client = Client::open(name, process::id()).unwrap();
    assert_eq!(client.status().unwrap(), RunStatus::Idle);
}

#[test]
fn synthetic_service_disconnects_a_raw_real_start_and_stays_idle() {
    with_service("synthetic-only", &current_sid(), |name| {
        // Bypass Client's capability check as another local program could.
        let mut pipe = handshake(name);
        send(&mut pipe, "START_REAL");
        assert_disconnected(pipe, name);
    });
}

#[test]
fn private_control_examples_match_the_host() {
    with_service("examples", &current_sid(), |name| {
        let mut pipe = handshake(name);
        for pair in examples()["controls"].as_array().unwrap() {
            send(&mut pipe, pair[0].as_str().unwrap());
            check_reply(&mut pipe, pair[1].as_str().unwrap());
        }
    });
}

#[test]
fn invalid_controls_and_bad_lengths_disconnect_without_reusing_a_run() {
    use std::io::Write;
    let sid = current_sid();
    for (i, request) in examples()["disconnect"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        with_service(&format!("invalid-{i}"), &sid, |name| {
            let mut pipe = handshake(name);
            send(&mut pipe, "START");
            check_reply(&mut pipe, "RUNNING");
            send(&mut pipe, request.as_str().unwrap());
            assert_disconnected(pipe, name);
        });
    }
    for length in [0_u32, 65, u32::MAX] {
        with_service(&format!("size-{length}"), &sid, |name| {
            let mut pipe = handshake(name);
            pipe.write_all(&length.to_le_bytes()).unwrap();
            assert_disconnected(pipe, name);
        });
    }
}

#[test]
fn a_silent_service_cannot_hang_client_negotiation() {
    let name = format!(r"\\.\pipe\FetcherTest-{}-silent", process::id());
    let _silent = host::Server::bind(&name, &current_sid()).unwrap();
    let before = std::time::Instant::now();
    assert_eq!(
        Client::open(&name, process::id()).err().unwrap().kind(),
        std::io::ErrorKind::TimedOut
    );
    assert!(before.elapsed() < Duration::from_secs(8));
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
    with_service("account", &current_sid(), |name| {
        for mut client in [
            Client::fake().unwrap(),
            Client::open(name, process::id()).unwrap(),
        ] {
            client.start().unwrap();
            client.subscribe().unwrap();
            let Some(Hello(hello)) = client.poll_inventory().unwrap() else {
                panic!("no hello")
            };
            assert!(
                hello
                    .server_version
                    .ends_with("+account-data.synthetic-pulls")
            );
            assert!(matches!(client.poll_inventory().unwrap(), Some(Lease(_))));
            assert!(matches!(client.poll_inventory().unwrap(), Some(Status(_))));
            let Some(Snapshot(gear)) = client.poll_inventory().unwrap() else {
                panic!("no gear")
            };
            assert!(client.poll_inventory().unwrap().is_none());
            let message = client
                .request_account_data(Default::default())
                .unwrap()
                .unwrap();
            assert_eq!(message.run_id, gear.run_id);
            assert_eq!(message.capture_session, gear.capture_session);
            assert_eq!(message.account, gear.account);
            assert_eq!(message.data.items.as_ref().unwrap()[0].count, 16000);
            assert!(message.data.pull_history.is_none());
            client.advance_synthetic().unwrap();
            assert!(matches!(client.poll_inventory().unwrap(), Some(Delta(d)) if d.seq == 2));
        }
    });
}

#[test]
fn account_updates_retain_the_unchanged_sections_and_disable_fresh_pulls_on_request() {
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    initial_snapshot(&mut client);
    client
        .request_account_data(super::History::Synthetic)
        .unwrap();
    client.advance_synthetic().unwrap();
    let updated = client
        .request_account_data(super::History::Synthetic)
        .unwrap()
        .unwrap();
    assert_eq!(updated.data.items.unwrap()[0].count, 14400);
    assert_eq!(updated.data.bangboo.unwrap()[0].id, 54001);
    assert_eq!(updated.data.pull_history.unwrap().pulls.len(), 2);
    client.request_account_data(Default::default()).unwrap();
    let super::Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no gear")
    };
    let data = backup.account_data().unwrap();
    assert_eq!(data.updated_at, 1766000030);
    assert!(data.pull_history.is_none());
}

#[test]
fn synthetic_history_needs_consent_and_stays_with_its_login() {
    use super::{Finish, History};
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    assert_eq!(
        client
            .request_account_data(History::Synthetic)
            .unwrap_err()
            .kind(),
        std::io::ErrorKind::Unsupported
    );
    initial_snapshot(&mut client);
    let account = client
        .request_account_data(History::Synthetic)
        .unwrap()
        .unwrap();
    let history = account.data.pull_history.unwrap();
    assert_eq!(history.pulls.len(), 2);
    assert_eq!(history.pulls[0].id, "1765000000000000042");
    for _ in 0..7 {
        client.advance_synthetic().unwrap();
    }
    // The subscriber has not yet seen the login change.
    assert!(
        client
            .request_account_data(History::Synthetic)
            .unwrap()
            .is_none()
    );
    while client.poll_inventory().unwrap().is_some() {}
    let next = client
        .request_account_data(History::Synthetic)
        .unwrap()
        .unwrap();
    assert_eq!(next.capture_session, 2);
    assert_eq!(next.data.inter_knot_level, Some(42));
    assert!(next.data.items.is_none());
    assert!(next.data.pull_history.is_none());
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
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    initial_snapshot(&mut client);
    client
        .request_account_data(super::History::Synthetic)
        .unwrap()
        .unwrap();
    for _ in 0..7 {
        client.advance_synthetic().unwrap();
    }
    let super::Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no gear")
    };
    assert_eq!(backup.snapshot().capture_session, 2);
    assert!(backup.account_data().is_none());
}

#[test]
fn disabled_history_keeps_only_saved_pulls_with_matching_agent_dates() {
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
        let mut client = Client::fake().unwrap();
        client.start().unwrap();
        initial_snapshot(&mut client);
        let data = client
            .request_account_data(Default::default())
            .unwrap()
            .unwrap();
        assert!(data.data.pull_history.is_none());
        let super::Finish::Backup(backup) = client.finish().unwrap() else {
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
fn history_joins_overlap_once_and_keeps_unread_channels_and_the_original_file() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("export.json");
    let previous = serde_json::json!({"accountData":{"version":1,"pullHistory":{
        "channels":[{"type":2,"readAt":1765000100},{"type":3,"readAt":1760000000}],
        "pulls":[
            {"id":"1765000000000000042","channelType":2,"itemId":1011,"rank":3,"time":1765000000},
            {"id":"5","channelType":2,"itemId":12001,"rank":2,"time":1700000000},
            {"id":"5","channelType":2,"itemId":12001,"rank":2,"time":1700000000},
            {"id":"4","channelType":3,"itemId":12002,"rank":2,"time":1690000000}
        ]
    }}})
    .to_string();
    std::fs::write(&path, &previous).unwrap();
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    initial_snapshot(&mut client);
    client
        .request_account_data(super::History::Synthetic)
        .unwrap();
    let super::Finish::Backup(backup) = client.finish().unwrap() else {
        panic!("no gear")
    };
    let copy = backup.save(&path).unwrap().unwrap();
    assert_eq!(std::fs::read_to_string(copy).unwrap(), previous);
    let file: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let history = &file["accountData"]["pullHistory"];
    let pulls: Vec<_> = history["pulls"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["id"].as_str().unwrap())
        .collect();
    assert_eq!(
        pulls,
        ["1765000000000000042", "1764000000000000007", "5", "4"]
    );
    assert_eq!(
        history["channels"][2],
        serde_json::json!({"type":3,"readAt":1760000000})
    );
}

#[test]
fn legacy_and_account_only_peers_receive_only_the_advertised_requests() {
    use super::{Finish, History};
    for (version, available) in [
        ("0.5.0", false),
        ("0.5.0+no-account-data.synthetic-pulls", false),
        ("0.5.0+account-data", true),
        ("0.5.0+account-data.synthetic-pulls", true),
    ] {
        let requests = if available {
            vec![("ACCOUNT", b"EMPTY".to_vec())]
        } else {
            vec![]
        };
        let mut client = scripted_account_peer(version, requests);
        initial_snapshot(&mut client);
        if !version.ends_with("+account-data.synthetic-pulls") {
            assert_eq!(
                client
                    .request_account_data(History::Synthetic)
                    .unwrap_err()
                    .kind(),
                std::io::ErrorKind::Unsupported
            );
        }
        let result = client.request_account_data(History::default());
        if available {
            assert!(result.unwrap().is_none());
        } else {
            assert_eq!(result.unwrap_err().kind(), std::io::ErrorKind::Unsupported);
        }
        let Finish::Backup(backup) = client.finish().unwrap() else {
            panic!("no gear")
        };
        assert!(backup.account_data().is_none());
    }
}

#[test]
fn malformed_optional_replies_never_cost_verified_gear_or_deliver_partial_pulls() {
    let example: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../libs/zzz/db/src/lib/liveImport/examples/10-account-data.json"
    ))
    .unwrap();
    let mut broken = example["steps"][4]["message"].clone();
    broken["runId"] = serde_json::json!("run-10000000-0000-4000-8000-000000000001");
    broken["data"]["pullHistory"]["channels"] = serde_json::json!([]);
    for bad in [b"not JSON".to_vec(), serde_json::to_vec(&broken).unwrap()] {
        let mut client = scripted_account_peer(
            "0.5.0+account-data.synthetic-pulls",
            vec![("ACCOUNT_PULLS", bad)],
        );
        let gear = initial_snapshot(&mut client);
        let account = client
            .request_account_data(super::History::Synthetic)
            .unwrap();
        assert!(account.is_none_or(|m| m.data.pull_history.is_none()));
        let super::Finish::Backup(backup) = client.finish().unwrap() else {
            panic!("no gear")
        };
        assert_eq!(backup.snapshot(), &gear);
        assert!(
            backup
                .account_data()
                .is_none_or(|d| d.pull_history.is_none())
        );
    }
}

fn scripted_account_peer(version: &str, optional: Vec<(&'static str, Vec<u8>)>) -> Client {
    let example: serde_json::Value = serde_json::from_str(include_str!(
        "../../../../libs/zzz/db/src/lib/liveImport/examples/01-initial-connection.json"
    ))
    .unwrap();
    let mut hello = example["steps"][0]["message"].clone();
    hello["serverVersion"] = version.into();
    let message = |index: usize| serde_json::to_vec(&example["steps"][index]["message"]).unwrap();
    let mut script = std::collections::VecDeque::from([
        (
            "HELLO 1 0.5.0 synthetic inventory-v1 finish-v1",
            b"WELCOME 1 0.5.0 synthetic inventory-v1 finish-v1".to_vec(),
        ),
        ("START", b"RUNNING".to_vec()),
        ("SUBSCRIBE", b"RUNNING".to_vec()),
        ("POLL", serde_json::to_vec(&hello).unwrap()),
        ("SUBSCRIBE", b"RUNNING".to_vec()),
        ("POLL", message(1)),
        ("POLL", message(6)),
        ("POLL", message(7)),
        ("POLL", b"EMPTY".to_vec()),
    ]);
    script.extend(optional);
    script.push_back(("FINISH", message(7)));
    let mut client = Client::negotiate(super::Endpoint::Scripted(script)).unwrap();
    client.start().unwrap();
    client
}

#[test]
fn fake_and_pipe_deliver_the_same_verified_inventory_independently_of_run_control() {
    with_service("snapshot", &current_sid(), |name| {
        for mut client in [
            Client::fake().unwrap(),
            Client::open(name, process::id()).unwrap(),
        ] {
            assert!(client.subscribe().is_err());
            client.start().unwrap();
            let first = initial_snapshot(&mut client);
            client.unsubscribe().unwrap();
            client.unsubscribe().unwrap();
            assert_eq!(client.status().unwrap(), RunStatus::Running);
            assert_eq!(initial_snapshot(&mut client), first);
            client.stop().unwrap();
            assert!(client.poll_inventory().unwrap().is_none());
            client.start().unwrap();
            assert_ne!(initial_snapshot(&mut client).run_id, first.run_id);
        }
    });
}

#[test]
fn resubscription_catches_up_and_a_new_login_retires_the_first_account() {
    use super::inventory::{AccountIdentity, ServerMessage::*, SessionState};
    let mut client = Client::fake().unwrap();
    client.start().unwrap();
    let first = initial_snapshot(&mut client);
    client.advance_synthetic().unwrap();
    assert!(
        matches!(client.poll_inventory().unwrap(), Some(Delta(d)) if d.base_seq == 1 && d.seq == 2 && d.discs.upsert[1].location == "Nekomata")
    );
    client.unsubscribe().unwrap();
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
    with_service("large", &current_sid(), |name| {
        let mut client = Client::open(name, process::id()).unwrap();
        client.start_large().unwrap();
        let initial = initial_snapshot(&mut client);
        assert_eq!(initial.discs.len(), 4100);
        for _ in 0..5 {
            client.advance_synthetic().unwrap();
        }
        assert!(
            matches!(client.poll_inventory().unwrap(), Some(Status(s)) if s.latest_seq == Some(6))
        );
        let Some(Snapshot(fresh)) = client.poll_inventory().unwrap() else {
            panic!("missing resync")
        };
        assert_eq!(fresh.seq, 6);
        assert_eq!(fresh.discs.len(), 4098);
        assert_eq!(fresh.wengines[1].level, 60);
        assert_eq!(fresh.agents[1].level, 60);
        assert!(client.poll_inventory().unwrap().is_none());
        assert_eq!(client.stop().unwrap(), RunStatus::Idle);
    });
}

#[test]
fn losing_the_controller_during_finish_never_replays_a_partial_backup() {
    use std::io::Read;
    with_service("lost-finish", &current_sid(), |name| {
        let mut pipe = handshake(name);
        send(&mut pipe, "START_LARGE");
        check_reply(&mut pipe, "RUNNING");
        send(&mut pipe, "FINISH");
        let mut length = [0; 4];
        pipe.read_exact(&mut length).unwrap();
        assert!(u32::from_le_bytes(length) > 65_536);
        drop(pipe);
        let mut next = Client::open(name, process::id()).unwrap();
        assert!(matches!(next.finish().unwrap(), super::Finish::AlreadyIdle));
        assert!(next.poll_inventory().unwrap().is_none());
    });
}

#[test]
fn abandoning_a_large_reply_releases_the_controller_without_replaying_data() {
    with_service("stalled", &current_sid(), |name| {
        let mut pipe = handshake(name);
        for (request, reply) in [
            ("START_LARGE", "RUNNING"),
            ("SUBSCRIBE", "RUNNING"),
            ("POLL", "hello"),
            ("POLL", "lease"),
            ("POLL", "status"),
        ] {
            send(&mut pipe, request);
            check_reply(&mut pipe, reply);
        }
        send(&mut pipe, "POLL");
        // Refuse to drain a snapshot that cannot fit in the pipe.
        thread::sleep(Duration::from_millis(5250));
        let mut next = Client::open(name, process::id()).unwrap();
        assert_eq!(next.status().unwrap(), RunStatus::Idle);
        assert!(next.poll_inventory().unwrap().is_none());
        drop(pipe);
    });
}
