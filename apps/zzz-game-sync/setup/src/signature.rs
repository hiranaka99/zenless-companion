//! Defense in depth. The caller must pin the whole package *before* launching it.
//! Windows validates this executable (including the embedded payloads), then
//! we compare the verified leaf with the exact DER certificate from the build.
use crate::system::wide;
use std::io;
use windows_sys::Win32::Security::WinTrust::*;

const SIGNER: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/signer.cer"));

pub fn check() -> io::Result<()> {
    check_file(&std::env::current_exe()?)
}

pub fn check_file(file: &std::path::Path) -> io::Result<()> {
    verify(file, true)
}

/// Previous pilot releases have distinct signing certificates. Require
/// Windows trust for rollback from the administrator-protected installation
/// only. New payloads always require this build's exact pinned leaf.
pub fn check_previous(file: &std::path::Path) -> io::Result<()> {
    verify(file, false)
}

fn verify(file: &std::path::Path, pin: bool) -> io::Result<()> {
    if SIGNER.is_empty() {
        return Err(io::Error::other(
            "Unsigned build. Use a signed Game sync setup.",
        ));
    }
    let path = wide(file);
    let mut file = WINTRUST_FILE_INFO {
        cbStruct: size_of::<WINTRUST_FILE_INFO>().try_into().unwrap(),
        pcwszFilePath: path.as_ptr(),
        ..Default::default()
    };
    let mut data = WINTRUST_DATA {
        cbStruct: size_of::<WINTRUST_DATA>().try_into().unwrap(),
        dwUIChoice: WTD_UI_NONE,
        dwUnionChoice: WTD_CHOICE_FILE,
        Anonymous: WINTRUST_DATA_0 { pFile: &mut file },
        dwStateAction: WTD_STATEACTION_VERIFY,
        dwProvFlags: WTD_CACHE_ONLY_URL_RETRIEVAL,
        ..Default::default()
    };
    let mut policy = WINTRUST_ACTION_GENERIC_VERIFY_V2;
    // SAFETY: path, file and data remain live through CLOSE. Only inspect the
    // provider's chain after success and while its state is still open.
    let trusted = unsafe {
        let handle = windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;
        let result = WinVerifyTrust(handle, &mut policy, (&raw mut data).cast());
        let matched =
            result == 0 && !data.hWVTStateData.is_null() && (!pin || matches_signer(&data));
        data.dwStateAction = WTD_STATEACTION_CLOSE;
        WinVerifyTrust(handle, &mut policy, (&raw mut data).cast());
        matched
    };
    if !trusted {
        return Err(io::Error::other(
            "Game sync setup signature is invalid or its publisher is not trusted.",
        ));
    }
    Ok(())
}

/// # Safety
/// Requires an open, verified Authenticode state.
unsafe fn matches_signer(data: &WINTRUST_DATA) -> bool {
    // SAFETY: these are borrowed pointers into the open provider state.
    // Index zero is the primary signer and its end-entity certificate.
    unsafe {
        let provider = WTHelperProvDataFromStateData(data.hWVTStateData);
        if provider.is_null() {
            return false;
        }
        let signer = WTHelperGetProvSignerFromChain(provider, 0, 0, 0);
        if signer.is_null() {
            return false;
        }
        let cert = WTHelperGetProvCertFromChain(signer, 0);
        let Some(leaf) = cert.as_ref().and_then(|entry| entry.pCert.as_ref()) else {
            return false;
        };
        !leaf.pbCertEncoded.is_null()
            && SIGNER.len() == leaf.cbCertEncoded as usize
            && std::slice::from_raw_parts(leaf.pbCertEncoded, SIGNER.len()) == SIGNER
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn unsigned_build_cannot_change_the_machine() {
        assert!(super::check().is_err());
    }
}
