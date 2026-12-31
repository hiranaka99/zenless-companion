use crate::inventory::{AccountDataMessage, ServerMessage, SnapshotMessage, StatusMessage};
use crate::{NoBackup, PullStatus, RunStatus};
use std::collections::VecDeque;
use std::io;

/// The last complete inventory, and whether a gap followed it.
pub(crate) type Finished = Result<(SnapshotMessage, bool), NoBackup>;

/// What a client can do with a Run, synthetic or real. Dropping it discards
/// the Run.
pub(crate) trait Run: Send {
    fn status(&self) -> RunStatus;
    fn subscribe(&mut self);
    fn unsubscribe(&mut self);
    fn poll(&mut self) -> Option<ServerMessage>;
    /// Only synthetic Runs have a script to step.
    #[cfg(any(test, feature = "synthetic"))]
    fn advance(&mut self) -> io::Result<()> {
        Ok(())
    }
    fn account_data(&self) -> Option<AccountDataMessage>;
    /// None unless the Run was asked to read Pull history.
    fn pull_history(&self) -> Option<PullStatus>;
    fn finish(self: Box<Self>) -> io::Result<Finished>;
}

/// Replace queued inventory with the current state. A pending hello and lease
/// still come first.
pub(crate) fn resync(
    queue: &mut VecDeque<ServerMessage>,
    status: &StatusMessage,
    snapshot: Option<ServerMessage>,
) {
    queue.retain(|event| matches!(event, ServerMessage::Hello(_) | ServerMessage::Lease(_)));
    queue.push_back(ServerMessage::Status(status.clone()));
    queue.extend(snapshot);
}
