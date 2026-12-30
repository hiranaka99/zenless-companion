//! Authenticate the token attached to the last successful pipe read.
//! No request fields are involved in determining who may control a Run.
use std::{
    io,
    os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle},
    ptr::null_mut,
};
use windows_sys::Win32::{
    Foundation::{HANDLE, LocalFree},
    Security::{
        Authorization::ConvertStringSidToSidW, CopySid, EqualSid, GetTokenInformation,
        RevertToSelf, SECURITY_MAX_SID_SIZE, SecurityIdentification, TOKEN_QUERY, TOKEN_STATISTICS,
        TokenSessionId, TokenStatistics, TokenUser,
    },
    System::{
        Pipes::{
            GetNamedPipeClientProcessId, GetNamedPipeClientSessionId, ImpersonateNamedPipeClient,
        },
        SystemServices::SE_TOKEN_USER,
        Threading::{GetCurrentThread, OpenThreadToken},
    },
};

#[derive(PartialEq)]
struct Controller {
    process: u32,
    session: u32,
    logon: (i32, u32),
}

pub(super) struct Enrollment {
    #[cfg(test)]
    pub(super) isolated: bool,
    sid: [u32; SECURITY_MAX_SID_SIZE as usize / 4],
    controller: Option<Controller>,
}

impl Enrollment {
    pub(super) fn parse(sid: &str) -> io::Result<Self> {
        // Only numeric SIDs may be interpolated into the pipe's SDDL.
        if !sid.starts_with("S-1-") || !sid[4..].bytes().all(|b| b.is_ascii_digit() || b == b'-') {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let text: Vec<u16> = sid.encode_utf16().chain([0]).collect();
        let mut raw = null_mut();
        let mut enrolled = Self {
            #[cfg(test)]
            isolated: false,
            sid: [0; SECURITY_MAX_SID_SIZE as usize / 4],
            controller: None,
        };
        // SAFETY: NUL terminated input. Copy the allocated SID to aligned,
        // fixed storage and free the original even on copy failure.
        unsafe {
            if ConvertStringSidToSidW(text.as_ptr(), &mut raw) == 0 {
                return Err(io::Error::last_os_error());
            }
            let copied = CopySid(SECURITY_MAX_SID_SIZE, enrolled.sid.as_mut_ptr().cast(), raw);
            LocalFree(raw);
            if copied == 0 {
                return Err(io::ErrorKind::InvalidData.into());
            }
        }
        Ok(enrolled)
    }

    pub(super) fn disconnected(&mut self) {
        self.controller = None;
    }

    fn requires_console(&self) -> bool {
        #[cfg(test)]
        {
            !self.isolated
        }
        #[cfg(not(test))]
        {
            cfg!(not(feature = "insecure-sandbox-test"))
        }
    }

    pub(super) fn check_session(&self) -> io::Result<()> {
        if let Some(owner) = &self.controller
            && self.requires_console()
        {
            super::console::require_exclusive(owner.session, owner.process)?;
        }
        Ok(())
    }

    /// The controller's Windows session.
    pub(super) fn authorize(&mut self, pipe: HANDLE) -> io::Result<u32> {
        let mut process = 0;
        let mut session = 0;
        // SAFETY: pipe is owned throughout, both outputs are writable DWORDs.
        if unsafe {
            GetNamedPipeClientProcessId(pipe, &mut process) == 0
                || GetNamedPipeClientSessionId(pipe, &mut session) == 0
        } || process == 0
        {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let logon = self.check_token(pipe, session)?;
        let peer = Controller {
            process,
            session,
            logon,
        };
        if self.controller.as_ref().is_some_and(|owner| owner != &peer) {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        self.controller = Some(peer);
        self.check_session()?;
        Ok(session)
    }

    fn check_token(&self, pipe: HANDLE, session: u32) -> io::Result<(i32, u32)> {
        // SAFETY: the server owns the pipe and has just read client data.
        if unsafe { ImpersonateNamedPipeClient(pipe) } == 0 {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let revert = Revert;
        let mut raw = null_mut();
        // SAFETY: OpenAsSelf checks access under the server token. On success
        // this thread owns a new query-only handle to the impersonation token.
        let token = unsafe {
            if OpenThreadToken(GetCurrentThread(), TOKEN_QUERY, 1, &mut raw) == 0 {
                return Err(io::Error::last_os_error());
            }
            OwnedHandle::from_raw_handle(raw)
        };
        drop(revert);
        let mut user = SE_TOKEN_USER::default();
        let mut statistics = TOKEN_STATISTICS::default();
        let mut token_session = 0_u32;
        let mut len = 0;
        // SAFETY: each output matches its token class. SE_TOKEN_USER includes
        // room for the SID and stays in place during EqualSid. Never follow
        // its pointer on query failure.
        let allowed = unsafe {
            GetTokenInformation(
                token.as_raw_handle(),
                TokenStatistics,
                (&raw mut statistics).cast(),
                size_of::<TOKEN_STATISTICS>().try_into().unwrap(),
                &mut len,
            ) != 0
                && statistics.ImpersonationLevel == SecurityIdentification
                && GetTokenInformation(
                    token.as_raw_handle(),
                    TokenSessionId,
                    (&raw mut token_session).cast(),
                    size_of::<u32>().try_into().unwrap(),
                    &mut len,
                ) != 0
                && session == token_session
                && GetTokenInformation(
                    token.as_raw_handle(),
                    TokenUser,
                    (&raw mut user).cast(),
                    size_of::<SE_TOKEN_USER>().try_into().unwrap(),
                    &mut len,
                ) != 0
                && EqualSid(
                    user.Anonymous1.User.Sid,
                    self.sid.as_ptr().cast_mut().cast(),
                ) != 0
        };
        if !allowed
            || (self.requires_console() && !super::console::console_logon(token.as_raw_handle()))
        {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let logon = statistics.AuthenticationId;
        Ok((logon.HighPart, logon.LowPart))
    }
}

struct Revert;
impl Drop for Revert {
    fn drop(&mut self) {
        // SAFETY: paired with successful impersonation on this same thread.
        if unsafe { RevertToSelf() } == 0 {
            // Continuing under the client's identity would be unsafe.
            std::process::abort();
        }
    }
}
