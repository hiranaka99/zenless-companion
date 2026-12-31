//! Trusted, compiled-in examples only. No path, origin or account input.
use crate::inventory::{
    AccountDataMessage, AccountIdentity, OutOfDateReason, SectionDelta, SessionState,
    SnapshotMessage, StatusMessage, UnverifiableAccount, UnverifiableReason,
};
use crate::inventory::{
    ServerMessage::{self, *},
    validate_server_message,
};
use crate::run::Finished;
use crate::{NoBackup, PullStatus, RunStatus, invalid};
use std::collections::VecDeque;
use std::io;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

const QUEUE_LIMIT: usize = 4;
const INITIAL: &str =
    include_str!("../../../libs/zzz/db/src/lib/liveImport/examples/01-initial-connection.json");

const SWAP: &str = include_str!(
    "../../../libs/zzz/db/src/lib/liveImport/examples/03-equipment-swap-and-unequip.json"
);
const UPGRADE: &str = include_str!(
    "../../../libs/zzz/db/src/lib/liveImport/examples/04-upgrade-and-progression.json"
);
const REMOVE: &str =
    include_str!("../../../libs/zzz/db/src/lib/liveImport/examples/05-confirmed-removal.json");
const LOGIN: &str = include_str!(
    "../../../libs/zzz/db/src/lib/liveImport/examples/07-new-login-and-account-switch.json"
);
const ACCOUNT: &str =
    include_str!("../../../libs/zzz/db/src/lib/liveImport/examples/10-account-data.json");

fn scenario(raw: &str) -> io::Result<Vec<ServerMessage>> {
    let example: serde_json::Value = serde_json::from_str(raw).map_err(|_| invalid())?;
    example["steps"]
        .as_array()
        .ok_or_else(invalid)?
        .iter()
        .filter(|s| s["direction"] == "server_to_client")
        .map(|s| {
            let msg = serde_json::from_value(s["message"].clone()).map_err(|_| invalid())?;
            validate_server_message(&msg).map_err(|_| invalid())?;
            Ok(msg)
        })
        .collect()
}

pub struct Run {
    hello: ServerMessage,
    lease: ServerMessage,
    status: StatusMessage,
    snapshot: Option<SnapshotMessage>,
    script: VecDeque<ServerMessage>,
    subscription: Option<VecDeque<ServerMessage>>,
    pull_history: bool,
}

impl Run {
    pub fn start(large: bool, pull_history: bool) -> io::Result<Self> {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let id = format!(
            "synthetic-{}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let [
            Hello(mut hello),
            Lease(mut lease),
            _,
            _,
            _,
            Status(mut status),
            Snapshot(mut snapshot),
        ]: [ServerMessage; 7] = scenario(INITIAL)?.try_into().map_err(|_| invalid())?
        else {
            return Err(invalid());
        };
        hello.server_version = concat!(env!("CARGO_PKG_VERSION"), "+account-data").into();
        hello.run_id = id.clone();
        lease.run_id = id.clone();
        lease.active_origin = Some("https://synthetic.invalid".into());
        status.run_id = id.clone();
        snapshot.run_id = id;
        if large {
            let disc = snapshot.discs.get(1).ok_or_else(invalid)?.clone();
            for index in 1000..5096 {
                let mut copy = disc.clone();
                copy.id = format!("disc:{index}");
                snapshot.discs.push(copy);
            }
            validate_server_message(&Snapshot(snapshot.clone())).map_err(|_| invalid())?;
        }
        let mut script = VecDeque::new();
        for example in [SWAP, UPGRADE, REMOVE, LOGIN] {
            script.extend(scenario(example)?);
        }
        // A delayed update from the retired first login.
        script.push_back(script.front().ok_or_else(invalid)?.clone());
        // Packet loss in the second login, then two new logins without usable gear.
        script.push_back(Status(StatusMessage {
            capture_session: 2,
            state: SessionState::OutOfDate,
            reason: Some(OutOfDateReason::PacketLoss),
            message: Some("Synthetic packet loss".into()),
            requires_new_login: Some(true),
            account: None,
            latest_seq: None,
            ..status.clone()
        }));
        script.push_back(Status(StatusMessage {
            capture_session: 3,
            state: SessionState::UnverifiableAccount,
            account: Some(AccountIdentity::Unverifiable(UnverifiableAccount {
                reason: UnverifiableReason::MissingAccountUid,
                message: "Synthetic login without UID".into(),
            })),
            latest_seq: None,
            ..status.clone()
        }));
        script.push_back(Status(StatusMessage {
            capture_session: 4,
            ..status.clone()
        }));
        script.push_back(Snapshot(SnapshotMessage {
            run_id: snapshot.run_id.clone(),
            account: snapshot.account.clone(),
            capture_session: 4,
            discs: Vec::new(),
            agents: Vec::new(),
            wengines: Vec::new(),
            ..snapshot
        }));
        Ok(Self {
            hello: Hello(hello),
            lease: Lease(lease),
            status,
            script,
            snapshot: Some(snapshot),
            subscription: None,
            pull_history,
        })
    }

    /// The first update stands for the player opening Search History. The
    /// second player never does.
    fn pull_status(&self) -> Option<PullStatus> {
        let read = self
            .snapshot
            .as_ref()
            .is_some_and(|snapshot| snapshot.capture_session == 1 && snapshot.seq > 1);
        self.pull_history.then_some(if read {
            PullStatus::Done { pulls: 2, new: 2 }
        } else {
            PullStatus::Waiting
        })
    }

    fn refresh(&mut self) {
        if let Some(queue) = &mut self.subscription {
            let snapshot = (self.status.state == SessionState::Ready)
                .then(|| self.snapshot.clone().map(Snapshot))
                .flatten();
            crate::run::resync(queue, &self.status, snapshot);
        }
    }
}

impl crate::run::Run for Run {
    fn status(&self) -> RunStatus {
        RunStatus::Running
    }

    fn subscribe(&mut self) {
        if self.subscription.is_none() {
            self.subscription = Some(VecDeque::from([self.hello.clone(), self.lease.clone()]));
            self.refresh();
        }
    }

    fn unsubscribe(&mut self) {
        self.subscription = None;
    }

    fn poll(&mut self) -> Option<ServerMessage> {
        self.subscription.as_mut()?.pop_front()
    }

    fn advance(&mut self) -> io::Result<()> {
        let Some(event) = self.script.pop_front() else {
            return Ok(());
        };
        match event {
            Delta(mut delta) => {
                if delta.capture_session < self.status.capture_session {
                    return Ok(());
                }
                let snapshot = self.snapshot.as_mut().ok_or_else(invalid)?;
                if delta.capture_session != snapshot.capture_session
                    || delta.base_seq != snapshot.seq
                    || delta.account != snapshot.account
                {
                    return Err(invalid());
                }
                delta.run_id = snapshot.run_id.clone();
                update(&mut snapshot.discs, &delta.discs, |v| &v.id);
                update(&mut snapshot.wengines, &delta.wengines, |v| &v.id);
                update(&mut snapshot.agents, &delta.agents, |v| &v.id);
                snapshot.seq = delta.seq;
                validate_server_message(&Snapshot(snapshot.clone())).map_err(|_| invalid())?;
                self.status.latest_seq = Some(delta.seq);
                if let Some(queue) = &mut self.subscription {
                    if queue.len() >= QUEUE_LIMIT {
                        self.refresh();
                    } else {
                        queue.push_back(Delta(delta));
                    }
                }
            }
            Status(mut status) => {
                status.run_id = self.status.run_id.clone();
                if status.state == SessionState::OutOfDate
                    && self.status.capture_session == status.capture_session
                {
                    status.account = self.status.account.clone();
                    status.latest_seq = self.status.latest_seq;
                } else {
                    self.snapshot = None;
                }
                if status.state == SessionState::Ready {
                    let Some(Snapshot(mut snapshot)) = self.script.pop_front() else {
                        return Err(invalid());
                    };
                    if status.account.as_ref() != Some(&snapshot.account)
                        || status.capture_session != snapshot.capture_session
                        || status.latest_seq != Some(snapshot.seq)
                    {
                        return Err(invalid());
                    }
                    snapshot.run_id = status.run_id.clone();
                    self.snapshot = Some(snapshot);
                }
                self.status = status;
                self.refresh();
            }
            _ => return Err(invalid()),
        }
        Ok(())
    }

    fn account_data(&self) -> Option<AccountDataMessage> {
        let snapshot = self.snapshot.as_ref()?;
        if self.subscription.is_none() || self.status.state != SessionState::Ready {
            return None;
        }
        let message = match snapshot.capture_session {
            1 => {
                let [
                    Hello(_),
                    Lease(_),
                    Status(_),
                    AccountData(mut message),
                    AccountData(update),
                ]: [ServerMessage; 5] = scenario(ACCOUNT).ok()?.try_into().ok()?
                else {
                    return None;
                };
                if message.account != snapshot.account
                    || message.capture_session != snapshot.capture_session
                {
                    return None;
                }
                // Scenario 10's second message changes the items and repeats the level.
                // Sections it omits still have their first values in this login.
                if snapshot.seq > 1 {
                    if update.account != message.account
                        || update.capture_session != message.capture_session
                        || update.run_id != message.run_id
                    {
                        return None;
                    }
                    message.data.updated_at = update.data.updated_at;
                    message.data.items = update.data.items.or(message.data.items);
                    message.data.inter_knot_level = update
                        .data
                        .inter_knot_level
                        .or(message.data.inter_knot_level);
                }
                message.run_id = snapshot.run_id.clone();
                if !matches!(self.pull_status(), Some(PullStatus::Done { .. })) {
                    message.data.pull_history = None;
                }
                message
            }
            // A different player. Only the level has arrived.
            2 => AccountDataMessage {
                protocol_version: snapshot.protocol_version,
                run_id: snapshot.run_id.clone(),
                capture_session: snapshot.capture_session,
                account: snapshot.account.clone(),
                data: crate::inventory::account_data::AccountData {
                    version: crate::inventory::account_data::ACCOUNT_DATA_VERSION,
                    game_version: "3.4".into(),
                    updated_at: 1_766_000_060,
                    inter_knot_level: Some(42),
                    items: None,
                    bangboo: None,
                    channels: None,
                    agents: None,
                    pull_history: None,
                },
            },
            _ => return None,
        };
        validate_server_message(&AccountData(message.clone())).ok()?;
        Some(message)
    }

    fn pull_history(&self) -> Option<PullStatus> {
        self.pull_status()
    }

    fn finish(self: Box<Self>) -> io::Result<Finished> {
        let Some(snapshot) = self.snapshot else {
            return Ok(Err(
                if self.status.state == SessionState::UnverifiableAccount {
                    NoBackup::Unverifiable
                } else {
                    NoBackup::Incomplete
                },
            ));
        };
        if snapshot.capture_session != self.status.capture_session
            || snapshot.run_id != self.status.run_id
            || self.status.account.as_ref() != Some(&snapshot.account)
            || self.status.latest_seq != Some(snapshot.seq)
        {
            return Err(invalid());
        }
        Ok(Ok((snapshot, self.status.state == SessionState::OutOfDate)))
    }
}

fn update<T: Clone>(items: &mut Vec<T>, changes: &SectionDelta<T>, id: fn(&T) -> &String) {
    items.retain(|item| !changes.remove.contains(id(item)));
    for changed in &changes.upsert {
        match items.iter_mut().find(|item| id(item) == id(changed)) {
            Some(item) => *item = changed.clone(),
            None => items.push(changed.clone()),
        }
    }
}
