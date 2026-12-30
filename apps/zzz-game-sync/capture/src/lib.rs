//! One-way link from the privileged capture helper to the control service.
//! The helper sends unparsed packets and accepts no requests.
#![cfg(windows)]

pub mod frame;
#[cfg(any(test, feature = "server"))]
pub mod server;

pub mod names;
pub mod windows_version;

/// FILE_READ_DATA | FILE_READ_ATTRIBUTES | SYNCHRONIZE. Nothing can be sent
/// to the helper.
pub const PIPE_RIGHTS: u32 = 0x0010_0081;
