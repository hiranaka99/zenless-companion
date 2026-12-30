//! The Windows account that may use Game sync.
use crate::system::{from_wide, wide};
use std::io;
use std::ptr::null_mut;
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::{
        Authorization::{ConvertSidToStringSidW, ConvertStringSidToSidW},
        LookupAccountNameW, LookupAccountSidW, SECURITY_MAX_SID_SIZE, SID_NAME_USE, SidTypeUser,
    },
    System::RemoteDesktop::{
        WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTS_INFO_CLASS, WTSDomainName,
        WTSFreeMemory, WTSQuerySessionInformationW, WTSUserName,
    },
};

#[derive(Debug, Eq, PartialEq)]
pub struct Player {
    pub sid: String,
    /// `DOMAIN\name`, for people to check.
    pub name: String,
}

/// Whoever is signed in to this desktop. When a different administrator
/// approves the prompt, this is still the player and not the administrator.
pub fn signed_in() -> io::Result<Player> {
    let user = session_text(WTSUserName)?;
    let domain = session_text(WTSDomainName)?;
    if user.is_empty() {
        return Err(io::Error::other("Nobody is signed in to this desktop."));
    }
    let name = format!(r"{domain}\{user}");
    let mut sid = [0_u32; SECURITY_MAX_SID_SIZE as usize / 4];
    let mut sid_size = SECURITY_MAX_SID_SIZE;
    let mut domain = [0_u16; 256];
    let mut domain_size = 256;
    let mut kind: SID_NAME_USE = 0;
    let mut text = null_mut();
    // SAFETY: every buffer is writable for the size passed with it. The SID
    // is used only after a successful lookup, and its text is freed.
    let sid = unsafe {
        if LookupAccountNameW(
            std::ptr::null(),
            wide(&name).as_ptr(),
            sid.as_mut_ptr().cast(),
            &mut sid_size,
            domain.as_mut_ptr(),
            &mut domain_size,
            &mut kind,
        ) == 0
            || ConvertSidToStringSidW(sid.as_mut_ptr().cast(), &mut text) == 0
        {
            return Err(io::Error::last_os_error());
        }
        let sid = from_wide(text);
        LocalFree(text.cast());
        sid
    };
    // Checks that the SID names a person.
    look_up(&sid)
}

fn session_text(class: WTS_INFO_CLASS) -> io::Result<String> {
    let mut text = null_mut();
    let mut bytes = 0;
    // SAFETY: both outputs are writable. On success the text is
    // NUL-terminated and must be freed.
    unsafe {
        if WTSQuerySessionInformationW(
            WTS_CURRENT_SERVER_HANDLE,
            WTS_CURRENT_SESSION,
            class,
            &mut text,
            &mut bytes,
        ) == 0
        {
            return Err(io::Error::last_os_error());
        }
        let value = from_wide(text);
        WTSFreeMemory(text.cast());
        Ok(value)
    }
}

/// The account behind a numeric SID. Refuses groups and built-in identities,
/// which would let more than one person in.
pub fn look_up(sid: &str) -> io::Result<Player> {
    let refused = || io::Error::other(format!("{sid:?} is not a Windows user account."));
    let person = ["S-1-5-21-", "S-1-12-1-"].iter().any(|prefix| {
        sid.strip_prefix(prefix)
            .is_some_and(|rest| rest.bytes().all(|b| b.is_ascii_digit() || b == b'-'))
    });
    if !person {
        return Err(refused());
    }
    let mut raw = null_mut();
    let mut name = [0_u16; 256];
    let mut name_size = 256;
    let mut domain = [0_u16; 256];
    let mut domain_size = 256;
    let mut kind: SID_NAME_USE = 0;
    // SAFETY: NUL-terminated input, buffers writable for their stated sizes.
    // Windows allocates the SID, which is freed on every path after success.
    let found = unsafe {
        if ConvertStringSidToSidW(wide(sid).as_ptr(), &mut raw) == 0 {
            return Err(refused());
        }
        let found = LookupAccountSidW(
            std::ptr::null(),
            raw,
            name.as_mut_ptr(),
            &mut name_size,
            domain.as_mut_ptr(),
            &mut domain_size,
            &mut kind,
        );
        LocalFree(raw);
        found
    };
    if found == 0 || kind != SidTypeUser {
        return Err(refused());
    }
    // SAFETY: a successful lookup terminated both buffers.
    let name = unsafe {
        format!(
            r"{}\{}",
            from_wide(domain.as_ptr()),
            from_wide(name.as_ptr())
        )
    };
    Ok(Player {
        sid: sid.to_owned(),
        name,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_one_persons_account_can_be_enrolled() {
        for sid in [
            "S-1-1-0",
            "S-1-5-18",
            "S-1-5-32-544",
            "S-1-5-32-545",
            "S-1-5-21-1);(A;;GA;;;WD",
            "Player",
            "",
        ] {
            assert!(look_up(sid).is_err(), "{sid}");
        }
    }

    #[test]
    fn a_users_sid_leads_back_to_the_user() {
        let output = std::process::Command::new("whoami")
            .args(["/user", "/fo", "csv", "/nh"])
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        let mut fields = text.trim().split(',').map(|field| field.trim_matches('"'));
        let (name, sid) = (fields.next().unwrap(), fields.next().unwrap());
        assert!(look_up(sid).unwrap().name.eq_ignore_ascii_case(name));
    }
}
