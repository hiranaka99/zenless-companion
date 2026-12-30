use super::export::{Export, Preferences};
use fetcher_service::{Client, RunStatus};
use std::{io, sync::mpsc, thread, time::Duration};

#[derive(Debug, PartialEq, Eq)]
pub enum State {
    Running,
    Stopped(Option<String>),
    Failed(&'static str),
}

fn recovery(error: io::Error) -> State {
    use io::ErrorKind::*;
    use windows_sys::Win32::Foundation::{
        ERROR_PIPE_BUSY, ERROR_SERVICE_DISABLED, ERROR_SERVICE_DOES_NOT_EXIST,
    };
    State::Failed(
        match (error.raw_os_error().map(i32::cast_unsigned), error.kind()) {
            (Some(ERROR_SERVICE_DOES_NOT_EXIST), _) => {
                "Service missing — ask an admin to install it"
            }
            (Some(ERROR_SERVICE_DISABLED), _) => "Service disabled — ask an admin to enable it",
            (Some(ERROR_PIPE_BUSY), _) | (_, ResourceBusy) => {
                "Service busy — close the other controller first"
            }
            (_, PermissionDenied) => "Access denied — check enrollment with an admin",
            (_, Unsupported | InvalidData) => "Incompatible service — install matching versions",
            _ => "Connection lost or refused — retry as the only local console user",
        },
    )
}

pub struct Run {
    stop: mpsc::SyncSender<()>,
    finished: mpsc::Receiver<()>,
}

impl Run {
    pub fn start(
        connect: impl FnOnce() -> io::Result<Client> + Send + 'static,
        prefs: Preferences,
        report: impl Fn(State) + Send + 'static,
    ) -> Self {
        let (stop, requests) = mpsc::sync_channel(1);
        let (done, finished) = mpsc::channel();
        thread::spawn(move || {
            let export = prefs.prepare();
            let saving = export.is_some();
            let result = control(connect, requests, export, &report);
            if saving {
                super::export::record(&result);
            }
            let _ = done.send(());
            report(result.map_or_else(recovery, State::Stopped));
        });
        Self { stop, finished }
    }

    pub fn stop(&self) {
        let _ = self.stop.try_send(());
    }

    pub fn shutdown(self) {
        self.stop();
        // Never join synchronous SCM/pipe I/O on the UI thread. On timeout,
        // process exit closes the controller and Fetcher discards its Run.
        let _ = self.finished.recv_timeout(Duration::from_secs(1));
    }
}

fn control(
    connect: impl FnOnce() -> io::Result<Client>,
    requests: mpsc::Receiver<()>,
    export: Option<Export>,
    report: impl Fn(State),
) -> io::Result<Option<String>> {
    let mut client = connect()?;
    if client.status()? != RunStatus::Idle {
        return Err(io::ErrorKind::ResourceBusy.into());
    }
    if requests.try_recv() != Err(mpsc::TryRecvError::Empty) {
        return Ok(None);
    }
    if client.start()? != RunStatus::Running {
        return Err(io::ErrorKind::InvalidData.into());
    }
    report(State::Running);
    // The pinned service expires a silent controller after ten seconds.
    while let Err(mpsc::RecvTimeoutError::Timeout) = requests.recv_timeout(Duration::from_secs(4)) {
        if client.status()? != RunStatus::Running {
            return Err(io::ErrorKind::NotConnected.into());
        }
    }
    if let Some(export) = export {
        return export.finish(client).map(Some);
    }
    if client.stop()? != RunStatus::Idle {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::{Run, State};
    use fetcher_service::Client;
    use std::{sync::mpsc, time::Duration};

    #[test]
    fn refused_connections_explain_recovery_instead_of_starting() {
        use std::io::{Error, ErrorKind};
        for (error, expected) in [
            (Error::from_raw_os_error(1060), "install"),
            (Error::from_raw_os_error(1058), "enable"),
            (Error::from_raw_os_error(231), "busy"),
            (Error::from_raw_os_error(5), "enrollment"),
            (ErrorKind::Unsupported.into(), "matching"),
            (ErrorKind::BrokenPipe.into(), "console"),
        ] {
            let (send, states) = mpsc::channel();
            let _run = Run::start(
                move || Err(error),
                Default::default(),
                move |state| send.send(state).unwrap(),
            );
            let State::Failed(reason) = states.recv_timeout(Duration::from_secs(2)).unwrap() else {
                panic!("unexpected Run");
            };
            assert!(reason.contains(expected), "{reason}");
        }
    }

    #[test]
    fn closing_during_a_stalled_connection_is_bounded_and_cancels_start() {
        let (resume, gate) = mpsc::channel();
        let (send, states) = mpsc::channel();
        let run = Run::start(
            move || {
                gate.recv_timeout(Duration::from_secs(3)).unwrap();
                Client::fake()
            },
            Default::default(),
            move |state| send.send(state).unwrap(),
        );
        let now = std::time::Instant::now();
        run.shutdown();
        assert!(now.elapsed() < Duration::from_secs(2));
        resume.send(()).unwrap();
        assert_eq!(
            states.recv_timeout(Duration::from_secs(1)).unwrap(),
            State::Stopped(None)
        );
    }

    #[test]
    fn fake_run_starts_and_repeated_stop_returns_to_idle() {
        let (send, states) = mpsc::channel();
        let run = Run::start(Client::fake, Default::default(), move |state| {
            send.send(state).unwrap()
        });
        let next = || states.recv_timeout(Duration::from_secs(2)).unwrap();
        assert_eq!(next(), State::Running);
        run.stop();
        run.stop();
        assert_eq!(next(), State::Stopped(None));
    }
}
