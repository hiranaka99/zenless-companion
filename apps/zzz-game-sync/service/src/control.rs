use crate::inventory::{ServerMessage, StatusMessage};
#[cfg(any(test, feature = "real-capture"))]
use crate::wire::REAL_RUNS;
use crate::wire::{HELLO, INCOMPATIBLE, WELCOME, invalid};
use std::collections::VecDeque;
use std::io;

/// What a controller can do with a Run, synthetic or real. Dropping it
/// discards the Run.
pub(crate) trait Run: Send {
    fn status(&self) -> &'static [u8] {
        b"RUNNING"
    }
    fn synthetic(&self) -> bool;
    fn subscribe(&mut self);
    fn unsubscribe(&mut self);
    fn poll(&mut self) -> Option<ServerMessage>;
    /// Only synthetic Runs have a script to step.
    fn advance(&mut self) -> io::Result<()> {
        Ok(())
    }
    fn account_data(&self, pulls: bool) -> Option<ServerMessage>;
    fn finish(self: Box<Self>) -> io::Result<Vec<u8>>;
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

#[derive(Default)]
enum Handshake {
    #[default]
    AwaitingHello,
    Compatible,
    Incompatible,
}

#[derive(Default)]
pub struct Control {
    handshake: Handshake,
    run: Option<Box<dyn Run>>,
    #[cfg(any(test, feature = "real-capture"))]
    real_runs: Option<std::sync::Arc<crate::real::RealRuns>>,
}

impl Control {
    #[cfg(any(test, feature = "real-capture"))]
    pub(crate) fn with_real_runs(real_runs: Option<std::sync::Arc<crate::real::RealRuns>>) -> Self {
        Self {
            real_runs,
            ..Self::default()
        }
    }

    fn welcome(&self) -> Vec<u8> {
        #[cfg(any(test, feature = "real-capture"))]
        if self.real_runs.is_some() {
            return [WELCOME, REAL_RUNS].concat();
        }
        WELCOME.to_vec()
    }

    /// False if the previous Run is still closing.
    fn start(&mut self, request: &[u8], windows_session: u32) -> io::Result<bool> {
        let synthetic = request != b"START_REAL";
        if let Some(run) = &self.run {
            return Ok(run.synthetic() == synthetic);
        }
        if synthetic {
            let run = crate::synthetic::Run::start(request == b"START_LARGE")?;
            self.run = Some(Box::new(run));
            return Ok(true);
        }
        #[cfg(any(test, feature = "real-capture"))]
        if let Some(real_runs) = &self.real_runs {
            self.run = real_runs
                .start(windows_session)?
                .map(|run| Box::new(run) as Box<dyn Run>);
            return Ok(self.run.is_some());
        }
        let _ = windows_session;
        Err(invalid())
    }

    pub fn running(&self) -> bool {
        self.run.is_some()
    }

    /// `windows_session` is the controller's. The fake has none.
    pub fn respond(&mut self, request: &[u8], windows_session: u32) -> io::Result<Vec<u8>> {
        match self.handshake {
            Handshake::AwaitingHello if request == HELLO => {
                self.handshake = Handshake::Compatible;
                return Ok(self.welcome());
            }
            Handshake::AwaitingHello => {
                self.handshake = Handshake::Incompatible;
                return Ok(INCOMPATIBLE.to_vec());
            }
            Handshake::Incompatible => return Err(invalid()),
            Handshake::Compatible => (),
        }
        match request {
            b"START" | b"START_LARGE" | b"START_REAL" => {
                if !self.start(request, windows_session)? {
                    return Ok(b"BUSY".to_vec());
                }
            }
            b"STOP" => self.run = None,
            b"ACCOUNT" | b"ACCOUNT_PULLS" => {
                let Some(message) = self
                    .run
                    .as_ref()
                    .and_then(|run| run.account_data(request == b"ACCOUNT_PULLS"))
                else {
                    return Ok(b"EMPTY".to_vec());
                };
                return serde_json::to_vec(&message).map_err(|_| invalid());
            }
            b"FINISH" => {
                let Some(run) = self.run.take() else {
                    return Ok(b"IDLE".to_vec());
                };
                return run.finish();
            }
            b"ADVANCE" => {
                let Some(run) = &mut self.run else {
                    return Ok(b"IDLE".to_vec());
                };
                run.advance()?;
            }
            b"SUBSCRIBE" => {
                let Some(run) = &mut self.run else {
                    return Ok(b"IDLE".to_vec());
                };
                run.subscribe();
            }
            b"UNSUBSCRIBE" => {
                if let Some(run) = &mut self.run {
                    run.unsubscribe()
                }
            }
            b"POLL" => {
                let Some(event) = self.run.as_mut().and_then(|run| run.poll()) else {
                    return Ok(b"EMPTY".to_vec());
                };
                crate::inventory::validate_server_message(&event).map_err(|_| invalid())?;
                return serde_json::to_vec(&event).map_err(|_| invalid());
            }
            b"STATUS" => (),
            _ => return Err(invalid()),
        }
        Ok(self
            .run
            .as_ref()
            .map_or(b"IDLE".as_slice(), |run| run.status())
            .to_vec())
    }
}
