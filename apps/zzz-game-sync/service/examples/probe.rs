//! Disposable VM smoke test. Never install or elevate via this executable.
#[cfg(windows)]
#[path = "probe/security.rs"]
mod security;

#[cfg(windows)]
fn main() -> Result<(), Box<dyn std::error::Error>> {
    use fetcher_service::{Client, RunStatus};
    use std::io::ErrorKind;

    let mode = std::env::args().nth(1);
    if mode.as_deref() == Some("fake") {
        inventory(Client::fake()?)?;
        account(Client::fake()?)?;
        return finish(Client::fake()?).map_err(Into::into);
    }
    if mode.as_deref() == Some("peer") {
        return security::peer().map_err(Into::into);
    }
    check_rights(!matches!(mode.as_deref(), Some("denied" | "other")))?;
    check_files()?;
    match mode.as_deref() {
        Some("ineligible") => security::ineligible(),
        Some("squatter") => security::squatter()?,
        Some("compete") => security::compete()?,
        Some("rights") => security::rights()?,
        Some("remote") => security::remote()?,
        Some("suspend") => security::suspend()?,
        Some("interrupt") => security::interrupt()?,
        Some("inventory") => inventory(Client::connect()?)?,
        Some("account") => account(Client::connect()?)?,
        Some("finish") => finish(Client::connect()?)?,
        Some("real") => real(Client::connect()?)?,
        Some("synthetic-only") => {
            let client = Client::connect()?;
            if client.offers_real_runs() {
                return Err("The installed service offers real capture".into());
            }
            println!("PASS: installed service advertises synthetic Runs only");
        }
        Some("exercise") => {
            let mut client = Client::connect()?;
            assert_eq!(client.status()?, RunStatus::Idle);
            for _ in 0..2 {
                assert_eq!(client.start()?, RunStatus::Running);
                assert_eq!(client.status()?, RunStatus::Running);
                assert_eq!(client.stop()?, RunStatus::Idle);
                assert_eq!(client.status()?, RunStatus::Idle);
            }
            println!("PASS: initial Idle, then Running -> Idle twice");
        }
        Some("denied" | "other") => match Client::connect() {
            Err(e) if e.kind() == ErrorKind::PermissionDenied => {
                if mode.as_deref() == Some("other") {
                    security::other()?;
                }
                println!("PASS: denied");
            }
            Err(e) => return Err(e.into()),
            Ok(_) => panic!("unexpected access to the service"),
        },
        Some("update") => {
            use std::sync::mpsc::{self, RecvTimeoutError};
            use std::time::Duration;

            let mut client = Client::connect()?;
            assert_eq!(client.start()?, RunStatus::Running);
            println!(
                "Running. Attempt the update as administrator. Press Enter after setup refuses."
            );
            let (send, input) = mpsc::channel();
            std::thread::spawn(move || {
                let _ = send.send(std::io::stdin().read_line(&mut String::new()));
            });
            loop {
                // Keep the controller alive until the tester confirms the refusal.
                match input.recv_timeout(Duration::from_secs(2)) {
                    Ok(Ok(1..)) => break,
                    Err(RecvTimeoutError::Timeout) => {
                        assert_eq!(client.status()?, RunStatus::Running);
                    }
                    _ => return Err("Missing confirmation of update refusal".into()),
                }
            }
            assert_eq!(client.status()?, RunStatus::Running);
            assert_eq!(client.stop()?, RunStatus::Idle);
            println!("PASS: the original Run continued until Stop");
        }
        Some("revoke") => {
            let mut client = Client::connect()?;
            assert_eq!(client.start()?, RunStatus::Running);
            println!("Running. Revoke access as administrator within two minutes.");
            let deadline = std::time::Instant::now() + std::time::Duration::from_secs(120);
            while let Ok(status) = client.status() {
                assert_eq!(status, RunStatus::Running);
                assert!(
                    std::time::Instant::now() < deadline,
                    "service stop timed out"
                );
                std::thread::sleep(std::time::Duration::from_millis(250));
            }
            drop(client);
            check_rights(false)?;
            assert_eq!(
                Client::connect().err().unwrap().kind(),
                ErrorKind::PermissionDenied
            );
            println!("PASS: active Run disconnected and further access denied");
        }
        _ => panic!("unknown probe mode, see SECURITY.md"),
    }
    Ok(())
}

/// A consenting tester plays normally. Prints counts and timings only.
#[cfg(windows)]
fn real(mut client: fetcher_service::Client) -> std::io::Result<()> {
    use fetcher_service::{Finish, RunStatus, inventory::ServerMessage};
    use std::io::{Error, ErrorKind};
    use std::time::{Duration, Instant};

    if !client.offers_real_runs() {
        return Err(ErrorKind::Unsupported.into());
    }
    client.start_real()?;
    println!("Log in to the game, then upgrade or equip something. Waiting up to 15 minutes.");
    let started = Instant::now();
    let mut subscribed = false;
    let mut reviewed = false;
    loop {
        if started.elapsed() > Duration::from_secs(15 * 60) {
            return Err(ErrorKind::TimedOut.into());
        }
        match client.status()? {
            RunStatus::Starting => (),
            RunStatus::Running if !subscribed => {
                client.subscribe()?;
                subscribed = true;
                println!("PASS: capturing after {} ms", started.elapsed().as_millis());
            }
            RunStatus::Running => (),
            status => return Err(Error::other(format!("the Run ended: {status:?}"))),
        }
        let at = started.elapsed().as_secs();
        match client.poll_inventory()? {
            Some(ServerMessage::Status(status)) => println!("{at} s: {:?}", status.state),
            Some(ServerMessage::Snapshot(snapshot)) => {
                reviewed = true;
                println!(
                    "PASS: {at} s: verified snapshot with {} Drive Discs, {} W-Engines, {} Agents",
                    snapshot.discs.len(),
                    snapshot.wengines.len(),
                    snapshot.agents.len()
                );
            }
            Some(ServerMessage::Delta(_)) if reviewed => {
                println!("PASS: {at} s: verified update");
                break;
            }
            Some(_) => (),
            None => std::thread::sleep(Duration::from_millis(100)),
        }
    }
    match client.finish()? {
        Finish::Backup(backup) => println!(
            "PASS: Stop returned one backup, from before a gap: {}. Nothing was saved.",
            backup.before_gap()
        ),
        _ => return Err(Error::other("no backup on Stop")),
    }
    assert_eq!(client.status()?, RunStatus::Idle);
    Ok(())
}

#[cfg(windows)]
fn account(mut client: fetcher_service::Client) -> std::io::Result<()> {
    use fetcher_service::{Finish, History, inventory::ServerMessage};
    use std::fs;

    let dir = tempfile::tempdir()?;
    let path = dir.path().join("export.json");
    let previous = br#"{"accountData":{"version":1,"pullHistory":{
        "channels":[{"type":2,"readAt":1765000100}],
        "pulls":[
            {"id":"1765000000000000042","channelType":2,"itemId":1011,"rank":3,"time":1765000000},
            {"id":"5","channelType":2,"itemId":12001,"rank":2,"time":1700000000},
            {"id":"5","channelType":2,"itemId":12001,"rank":2,"time":1700000000}
        ]}}}"#;
    fs::write(&path, previous)?;
    client.start()?;
    client.subscribe()?;
    while let Some(event) = client.poll_inventory()? {
        assert!(!matches!(event, ServerMessage::AccountData(_)));
    }
    let disabled = client
        .request_account_data(History::default())?
        .expect("missing account");
    assert!(disabled.data.pull_history.is_none());
    let opted = client
        .request_account_data(History::Synthetic)?
        .expect("missing account");
    assert!(opted.data.pull_history.is_some_and(|h| h.pulls.len() == 2));
    let Finish::Backup(backup) = client.finish()? else {
        panic!("no gear")
    };
    let copy = backup.save(&path)?.expect("missing prior export");
    assert!(fs::read(copy)? == previous);
    let joined = fs::read(&path)?;
    let file: serde_json::Value = serde_json::from_slice(&joined)?;
    let pulls = file["accountData"]["pullHistory"]["pulls"]
        .as_array()
        .unwrap();
    assert!(pulls.len() == 3 && pulls[2]["id"] == "5");
    println!("PASS: optional data, default off, synthetic consent and deduplicated older pulls");

    client.start()?;
    client.subscribe()?;
    while client.poll_inventory()?.is_some() {}
    client
        .request_account_data(History::Synthetic)?
        .expect("missing first account");
    for _ in 0..7 {
        client.advance_synthetic()?;
    }
    while client.poll_inventory()?.is_some() {}
    let next = client
        .request_account_data(History::Synthetic)?
        .expect("missing second account");
    assert!(next.capture_session == 2 && next.data.pull_history.is_none());
    let Finish::Backup(backup) = client.finish()? else {
        panic!("no gear")
    };
    drop(client);
    let copy = backup.save(&path)?.expect("missing history copy");
    assert!(fs::read(copy)? == joined);
    let file: serde_json::Value = serde_json::from_slice(&fs::read(path)?)?;
    let data = &file["accountData"];
    assert!(data["interKnotLevel"] == 42 && data.get("items").is_none());
    assert!(data.get("pullHistory").is_none() && file["characters"][0]["key"] == "Miyabi");
    assert_eq!(fs::read_dir(dir.path())?.count(), 3);
    dir.close()?;
    println!("PASS: switched account, interrupted history omitted, prior files protected");
    Ok(())
}

#[cfg(windows)]
fn finish(mut client: fetcher_service::Client) -> std::io::Result<()> {
    use fetcher_service::{Finish, NoBackup, RunStatus};
    use std::fs;

    let dir = tempfile::tempdir()?;
    let path = dir.path().join("export.json");
    let previous = br#"{"accountData":{"version":99,"pullHistory":{"future":true}}}"#;
    fs::write(&path, previous)?;
    for (steps, reason) in [
        (6, NoBackup::Incomplete),
        (11, NoBackup::Unverifiable),
        (12, NoBackup::Empty),
    ] {
        client.start()?;
        for _ in 0..steps {
            client.advance_synthetic()?;
        }
        assert!(matches!(client.finish()?, Finish::Unavailable(actual) if actual == reason));
        assert!(matches!(client.finish()?, Finish::AlreadyIdle));
        assert!(fs::read(&path)? == previous);
    }
    println!("PASS: no backup after incomplete, unverifiable and empty logins");

    client.start()?;
    for _ in 0..10 {
        client.advance_synthetic()?;
    }
    let Finish::Backup(backup) = client.finish()? else {
        panic!("no backup before gap")
    };
    assert!(backup.before_gap());
    assert_eq!(client.status()?, RunStatus::Idle);
    assert!(matches!(client.finish()?, Finish::AlreadyIdle));
    drop(client);
    let copy = backup.save(&path)?.expect("no protected prior export");
    assert!(fs::read(copy)? == previous);
    let file: serde_json::Value = serde_json::from_slice(&fs::read(path)?)?;
    assert_eq!(file["format"], "ZOD");
    assert_eq!(file["version"], 1);
    assert_eq!(file["characters"][0]["key"], "Miyabi");
    assert_eq!(file["characters"][0]["mindscape"], 3);
    assert_eq!(file["wengines"][0]["id"], "zzz_wengine_61");
    assert!(file["discs"][0].get("id").is_none());
    assert!(file.get("accountData").is_none());
    assert_eq!(fs::read_dir(dir.path())?.count(), 2);
    dir.close()?;
    println!("PASS: one pre-gap ZOD saved as player, prior file preserved, test files removed");
    Ok(())
}

#[cfg(windows)]
fn check_files() -> std::io::Result<()> {
    use std::{fs::OpenOptions, io::ErrorKind, os::windows::fs::OpenOptionsExt, path::PathBuf};
    use windows_sys::Win32::Storage::FileSystem::{
        DELETE, FILE_DELETE_CHILD, FILE_FLAG_BACKUP_SEMANTICS, FILE_WRITE_DATA, WRITE_DAC,
        WRITE_OWNER,
    };

    let dir = PathBuf::from(std::env::var_os("ProgramFiles").unwrap())
        .join(fetcher_service::names::FOLDER);
    let binary = dir.join("fetcher-service.exe");
    for path in [&dir, &binary] {
        for right in [
            FILE_WRITE_DATA,
            DELETE,
            WRITE_DAC,
            WRITE_OWNER,
            FILE_DELETE_CHILD,
        ] {
            if path == &binary && right == FILE_DELETE_CHILD {
                continue;
            }
            match OpenOptions::new()
                .access_mode(right)
                .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
                .open(path)
            {
                Err(e) if e.kind() == ErrorKind::PermissionDenied => (),
                Err(e) => return Err(e),
                Ok(_) => panic!("unexpected write or replacement right {right:#x} on {path:?}"),
            }
        }
    }
    println!("PASS: protected directory and executable");
    Ok(())
}

// Request each right separately, without actually using the handle to mutate anything.
#[cfg(windows)]
fn check_rights(enrolled: bool) -> windows_service::Result<()> {
    use windows_service::{
        Error,
        service::ServiceAccess as Access,
        service_manager::{ServiceManager, ServiceManagerAccess},
    };
    let manager = ServiceManager::local_computer(None::<&str>, ServiceManagerAccess::CONNECT)?;
    for right in [
        Access::CHANGE_CONFIG,
        Access::DELETE,
        Access::WRITE_DAC,
        Access::WRITE_OWNER,
        Access::STOP,
        Access::READ_CONTROL,
        Access::INTERROGATE,
        Access::PAUSE_CONTINUE,
        Access::USER_DEFINED_CONTROL,
        Access::from_bits_retain(0x8), // SERVICE_ENUMERATE_DEPENDENTS
        Access::QUERY_CONFIG,
        Access::QUERY_STATUS,
        Access::START,
    ] {
        let allowed = enrolled && (right == Access::QUERY_STATUS || right == Access::START);
        match manager.open_service(fetcher_service::names::CONTROL_SERVICE, right) {
            Ok(_) => assert!(allowed, "unexpected grant of {right:?}"),
            Err(Error::Winapi(e)) if e.kind() == std::io::ErrorKind::PermissionDenied => {
                assert!(!allowed, "missing grant of {right:?}");
            }
            Err(e) => return Err(e),
        }
    }
    println!("PASS: service permissions");
    Ok(())
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}

#[cfg(windows)]
fn inventory(mut client: fetcher_service::Client) -> std::io::Result<()> {
    use fetcher_service::RunStatus::*;
    use fetcher_service::inventory::{AccountIdentity, LeaseRole, ServerMessage::*, SessionState};
    assert_eq!(client.status()?, Idle);
    assert_eq!(client.start()?, Running);
    assert_eq!(client.start()?, Running);
    let mut run = None;
    for seq in [1, 3] {
        client.subscribe()?;
        let Some(Hello(hello)) = client.poll_inventory()? else {
            panic!("missing hello")
        };
        assert_eq!(
            hello.run_id,
            *run.get_or_insert_with(|| hello.run_id.clone())
        );
        client.subscribe()?;
        assert!(
            matches!(client.poll_inventory()?, Some(Lease(l)) if l.role == LeaseRole::Active && l.run_id == hello.run_id && l.active_client_id.as_ref() == Some(&hello.client_id))
        );
        assert!(
            matches!(client.poll_inventory()?, Some(Status(s)) if s.state == SessionState::Ready && s.latest_seq == Some(seq))
        );
        assert!(
            matches!(client.poll_inventory()?, Some(Snapshot(s)) if s.capture_session == 1 && s.seq == seq && s.run_id == hello.run_id && matches!(&s.account, AccountIdentity::Verified(a) if a.id == "America:10000001"))
        );
        if seq == 1 {
            client.advance_synthetic()?;
            assert!(
                matches!(client.poll_inventory()?, Some(Delta(d)) if d.base_seq == 1 && d.seq == 2)
            );
            client.unsubscribe()?;
            assert_eq!(client.status()?, Running);
            client.advance_synthetic()?;
        }
    }
    for seq in 4..=6 {
        client.advance_synthetic()?;
        assert!(
            matches!(client.poll_inventory()?, Some(Delta(d)) if d.base_seq == seq - 1 && d.seq == seq)
        );
    }
    client.advance_synthetic()?;
    assert!(
        matches!(client.poll_inventory()?, Some(Status(s)) if s.capture_session == 2 && s.state == SessionState::CapturingInitialInventory)
    );
    client.advance_synthetic()?;
    assert!(matches!(client.poll_inventory()?, Some(Status(s)) if s.latest_seq == Some(1)));
    assert!(
        matches!(client.poll_inventory()?, Some(Snapshot(s)) if s.capture_session == 2 && s.seq == 1 && matches!(&s.account, AccountIdentity::Verified(a) if a.id == "Europe:20000002"))
    );
    client.advance_synthetic()?;
    assert!(
        matches!(client.poll_inventory()?, Some(Delta(d)) if d.capture_session == 2 && d.seq == 2)
    );
    client.advance_synthetic()?;
    assert!(client.poll_inventory()?.is_none());
    assert_eq!(client.stop()?, Idle);
    assert_eq!(client.stop()?, Idle);
    println!("PASS: negotiated inventory, lease, ordered updates, resubscription and new login");

    assert_eq!(client.start_large()?, Running);
    client.subscribe()?;
    for _ in 0..5 {
        client.advance_synthetic()?;
    }
    assert!(matches!(client.poll_inventory()?, Some(Hello(_))));
    assert!(matches!(client.poll_inventory()?, Some(Lease(_))));
    assert!(matches!(client.poll_inventory()?, Some(Status(s)) if s.latest_seq == Some(6)));
    assert!(
        matches!(client.poll_inventory()?, Some(Snapshot(s)) if s.discs.len() == 4098 && s.seq == 6)
    );
    assert!(client.poll_inventory()?.is_none());
    assert_eq!(client.stop()?, Idle);
    println!("PASS: large inventory resynchronized after overflow, stopped cleanly");
    Ok(())
}
