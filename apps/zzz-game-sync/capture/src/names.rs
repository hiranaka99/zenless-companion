//! What Windows knows the installed services by. They belong to Zenless
//! Companion, which installs and removes them.

/// Decodes and answers the app.
pub const CONTROL_SERVICE: &str = "ZenlessCompanionSync";
/// `NT SERVICE\<control service>`, the only reader of the helper's packets.
/// Windows derives it from the name.
pub const CONTROL_SERVICE_SID: &str = "S-1-5-80-615673187-606696713-662482823-3231389220-323204150";
pub const CONTROL_PIPE: &str = r"\\.\pipe\ZenlessCompanionSync-v1";
/// The privileged capture helper.
pub const CAPTURE_SERVICE: &str = "ZenlessCompanionCapture";
pub const CAPTURE_PIPE: &str = r"\\.\pipe\ZenlessCompanionCapture-v1";
/// Under Program Files. Holds both executables.
pub const FOLDER: &str = "Zenless Companion Service";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_reader_is_the_control_services_own_account() {
        let output = std::process::Command::new("sc.exe")
            .args(["showsid", CONTROL_SERVICE])
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        assert!(
            text.split_whitespace()
                .any(|word| word == CONTROL_SERVICE_SID),
            "{text}"
        );
    }
}
