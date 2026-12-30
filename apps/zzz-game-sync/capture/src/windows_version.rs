//! Game sync needs Windows 11: only its capture interface can run beside
//! other captures. Companion desktop has the same minimum version.

/// The first Windows 11 release.
const WINDOWS_11: u32 = 22_000;

/// Whether this PC can run the services at all.
#[must_use]
pub fn supported() -> bool {
    supported_build(build())
}

fn supported_build(number: u32) -> bool {
    number >= WINDOWS_11
}

/// The real build number, whatever compatibility mode the process is in.
fn build() -> u32 {
    use windows_sys::Wdk::System::SystemServices::RtlGetVersion;
    use windows_sys::Win32::System::SystemInformation::OSVERSIONINFOW;
    let mut version = OSVERSIONINFOW {
        dwOSVersionInfoSize: size_of::<OSVERSIONINFOW>().try_into().unwrap(),
        ..Default::default()
    };
    // SAFETY: the structure is writable and states its own size.
    if unsafe { RtlGetVersion(&raw mut version) } != 0 || version.dwMajorVersion < 10 {
        return 0;
    }
    version.dwBuildNumber
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_windows_10_and_unknown_versions() {
        assert!(!supported_build(0));
        assert!(!supported_build(19045));
        assert!(!supported_build(WINDOWS_11 - 1));
        assert!(supported_build(WINDOWS_11));
    }

    #[test]
    fn reads_the_same_build_as_the_command_line() {
        let output = std::process::Command::new("cmd")
            .args(["/c", "ver"])
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        assert!(text.contains(&format!("10.0.{}", build())), "{text}");
    }
}
