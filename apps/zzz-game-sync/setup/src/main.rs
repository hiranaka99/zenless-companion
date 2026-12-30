//! Installs, updates and removes Zenless Companion's Game sync service.
//! Companion's installer carries it and runs it elevated:
//!
//! ```text
//! fetcher-service-setup player
//! fetcher-service-setup install <Windows SID>
//! fetcher-service-setup verify|revoke|remove
//! ```
#[cfg(windows)]
mod account;
#[cfg(windows)]
mod files;
#[cfg(windows)]
mod install;
#[cfg(windows)]
mod scm;
#[cfg(windows)]
mod signature;
#[cfg(windows)]
mod system;

#[cfg(windows)]
fn main() -> std::process::ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let result = match args.as_slice() {
        ["player"] => {
            account::signed_in().map(|player| println!("{}\t{}", player.sid, player.name))
        }
        ["check-package"] => signature::check(),
        ["install", sid] => signature::check().and_then(|()| install::install(sid)),
        ["verify"] => install::verify(),
        ["revoke"] => signature::check().and_then(|()| install::revoke()),
        ["remove"] => signature::check().and_then(|()| install::remove()),
        _ => Err(std::io::Error::other(
            "usage: player | check-package | install <SID> | verify | revoke | remove",
        )),
    };
    match result {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            std::process::ExitCode::FAILURE
        }
    }
}

#[cfg(not(windows))]
fn main() {
    panic!("Windows required")
}
