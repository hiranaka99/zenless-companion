//! Trusted Windows paths, identity and Authenticode checks shared by both installers.
#![cfg(windows)]
pub mod account;
pub mod signature;
pub mod system;
