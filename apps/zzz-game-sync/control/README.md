# Private synthetic control v1

The Windows Rust client and service are pinned together at 0.5.0. Use the
[library and disposable VM instructions](../README.md).
The endpoint is a single local named pipe. Nothing listens on a browser port.
These controls never go over the public Live Import WebSocket.

Each direction uses a four-byte unsigned little-endian payload length and
exactly that many bytes. One request has one reply. The client waits for the
whole reply before sending again. Payloads are 1–64 bytes for requests and
1–2,097,152 for replies. A controller has five seconds for each round trip.
A partial request or blocked response expires five seconds after the first
request byte. Disconnect discards the controller, queued events and Run.

[Executable examples](examples.json) give the exact ASCII payload pairs.
The first exchange must match the private control version, exact component
version and all three capabilities (`synthetic inventory-v1 finish-v1`).
The 0.2.0 pair can still be used together for inventory only.
A mismatch yields `INCOMPATIBLE`
and no further controls are accepted. There is no downgrade. Unknown commands,
extra arguments and invalid lengths disconnect. No path, URL, update or
caller-defined data is accepted. Optional capabilities are advertised
separately in the inventory hello, after this unchanged handshake.

| Request | Effect and reply |
| --- | --- |
| `STATUS` | `IDLE`, `RUNNING` or, for a real Run, `STARTING`, `UNAVAILABLE` or `INTERRUPTED`, independently of inventory readiness |
| `START` / `START_LARGE` | Start once, or keep the current Run unchanged. The large fixture adds 4,096 unequipped discs. |
| `START_REAL` | Start a real Run, or keep the current one unchanged. Only when `real-runs-v1` is advertised. `BUSY` if the previous capture is still closing. |
| `STOP` | Discard the Run and return `IDLE`, including on repeat |
| `FINISH` | Stop the Run and consume its result. Return `IDLE` if there is no Run, including after either Stop command. |
| `SUBSCRIBE` / `UNSUBSCRIBE` | Attach or detach one inventory subscriber and return Run status. Repeating either has no effect. |
| `ADVANCE` | Step the fixed synthetic script once and return Run status. No effect after the last step. |
| `POLL` | Consume one validated UTF-8 v1 server message or return `EMPTY`. In the examples, lowercase replies denote the JSON message type. |
| `ACCOUNT` | Request one `account_data` reply without fresh Pull history, or `EMPTY` when unavailable. |
| `ACCOUNT_PULLS` | Request one `account_data` reply including completed synthetic history channels where available. |

A subscription gets hello, active lease, status and (when ready) the full
current snapshot before any delta. The reserved origin `https://synthetic.invalid`
is a lease label only. Each Run starts ready with the verified inventory in
[scenario 01](../../../libs/zzz/db/src/lib/liveImport/examples/01-initial-connection.json).
The first five steps apply scenarios 03–05, advancing sequence 1 through 6
even when detached. Scenario 07 supplies the next three steps, starting a
new Capture session, producing its new snapshot at sequence 1 and then a
delta at sequence 2. A delayed first-login delta is ignored on step nine.
Step ten marks a packet gap. Subscribers receive out-of-date status and
cannot resync the pre-gap snapshot. Steps eleven and twelve start new
logins with an unverifiable identity and a verified empty inventory respectively.

## Real Runs

A service built for real Runs adds ` real-runs-v1` to its `WELCOME`. The client's
`HELLO` does not change. Other services treat `START_REAL` as an unknown
control. Either start command returns `BUSY` while a Run of the other kind is
active, so one never stands in for the other.

`UNAVAILABLE` and `INTERRUPTED` stay until `STOP` or `FINISH`. Starting again
before that only repeats the status. An interrupted capture also marks the
inventory out of date. `FINISH` follows the table below, with `GAP ` when the
capture broke or lost packets after the last complete inventory.

The lease label is `https://managed.invalid` and the inventory hello
advertises `0.5.0+account-data`. `ACCOUNT_PULLS` always returns `EMPTY` and
`ADVANCE` has no effect. The queue holds at most 64
messages. Overflow resyncs it as described [below](#queue). A new login is
queued in order, and clients ignore anything left from the previous one.

## Optional Account data

The private inventory hello advertises `0.5.0+account-data.synthetic-pulls`.
The original 0.3.0 client ignored build metadata and received
gear only. The new client requires the `account-data` token for either request
and additionally requires `synthetic-pulls` for `ACCOUNT_PULLS`. The original
0.3.0 service advertised neither. Neither request affects `POLL`, sequence
numbers or `FINISH`. No subscription automatically requests Account data.

Subscribe and poll through the current verified snapshot first. Each request
is independent. Only a ready, subscribed Run can supply data. The client
checks the validated v1 envelope against the Run, Capture session and
account of the snapshot. It ignores unusable optional replies and checks
the identity again before attaching any data to the local backup. Frame
and transport failures still end the connection.

The first login uses [scenario 10](../../../libs/zzz/db/src/lib/liveImport/examples/10-account-data.json).
From the first advance onward, its later item counts replace the initial
counts. Omitted sections keep their last values for this login. The second
login has only an Inter-Knot level, with history interrupted before any
channel completed. Missing sections are unknown. There is no network
operation, authorization field or option to request real history.

## Finish result

`FINISH` needs no subscriber. The service consumes the Run before sending
the reply. A failed transfer cannot be resumed. It returns one of these
payloads, subject to the same size and timeout limits as `POLL`.

| Payload | Outcome |
| --- | --- |
| `IDLE` | No Run to stop |
| `INCOMPLETE` | No complete snapshot for this login (step six) |
| `UNVERIFIABLE` | Unverified account (step eleven) |
| `EMPTY` | Verified snapshot without any items (step twelve) |
| UTF-8 v1 snapshot | Last complete, verified, nonempty inventory for this login |
| ASCII `GAP ` followed by a UTF-8 v1 snapshot | Same result from before a gap (step ten, Capture session 2, sequence 2) |

Both ends validate snapshots. The client converts the result to ZOD locally.
There is no save command, path field or change to the public WebSocket.

## Queue

The queue holds at most four messages. On overflow or login change the
service preserves pending hello and lease, discards pending inventory and
sends current status and a complete snapshot when ready. Resubscription
after detach obtains a fresh view. No old updates are replayed. The same
synthetic script and validator run in the in-memory fake.
