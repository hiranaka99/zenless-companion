//! Writes a backup to a file.
use crate::Backup;
use fetcher_export::{Zood, persist, saved_pulls::SavedPulls};
use std::io;
use std::path::{Path, PathBuf};

impl Backup {
    /// Save a ZOD file. Return the protected previous file's path if an
    /// export was replaced. The caller has checked that the path is safe to
    /// write to.
    pub fn save(self, path: &Path) -> io::Result<Option<PathBuf>> {
        let snapshot = *self.snapshot;
        let mut export = Zood::new(
            "zzz-fetcher",
            snapshot.agents.into_iter().map(Into::into).collect(),
            snapshot.discs.into_iter().map(Into::into).collect(),
            snapshot.wengines.into_iter().map(Into::into).collect(),
        );
        export.account_data = self.account_data.map(|data| *data);
        let previous = persist::keep_previous(path, "previous")?;
        // Read exactly the protected bytes. Synthetic Runs use the fixture clock.
        if let (Some(copy), Some(data)) = (&previous, &mut export.account_data)
            && let Some(saved) = SavedPulls::load(copy, data.updated_at)
        {
            saved.carry_over(data);
        }
        persist::save_json(path, &export)?;
        Ok(previous)
    }
}
