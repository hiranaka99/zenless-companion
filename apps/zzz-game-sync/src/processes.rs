//! Whether the game runs, read without opening any process.
use fetcher_capture::{Process, processes};
use std::io;

/// Check the player's session without opening the game or starting capture.
pub fn game_running() -> io::Result<bool> {
    #[cfg(not(feature = "synthetic"))]
    let game = fetcher_capture::GAME_EXE;
    #[cfg(feature = "synthetic")]
    let game = "CompanionTestGame.exe";
    running_in_session(&processes()?, std::process::id(), game)
}

fn running_in_session(list: &[Process], own_id: u32, game: &str) -> io::Result<bool> {
    let own = list
        .iter()
        .find(|process| process.id == own_id)
        .ok_or(io::ErrorKind::NotFound)?;
    Ok(list
        .iter()
        .any(|process| process.session == own.session && process.name.eq_ignore_ascii_case(game)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn game_must_be_in_our_session_and_a_missing_session_is_unknown() {
        let process = |id, session, name: &str| Process {
            id,
            session,
            name: name.into(),
        };
        let list = [
            process(1, 1, "companion.exe"),
            process(2, 2, "game.exe"),
            process(3, 1, "GAME.EXE"),
        ];
        assert!(running_in_session(&list, 1, "game.exe").unwrap());
        assert!(!running_in_session(&list[..2], 1, "game.exe").unwrap());
        assert!(running_in_session(&list, 4, "game.exe").is_err());
    }
}
