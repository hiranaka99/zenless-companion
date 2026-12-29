//! One instance per worker. JS only borrows the scratch buffer between
//! calls. Rust owns every allocation, including the state across slices.
use crate::{CoordinatorState, WorkerState};
use serde::{Serialize, de::DeserializeOwned};
use std::cell::RefCell;

thread_local! {
    static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static COORDINATOR: RefCell<Option<CoordinatorState>> = const { RefCell::new(None) };
    static UPDATE: RefCell<crate::Update> = RefCell::default();
    static WORKER: RefCell<Option<WorkerState>> = const { RefCell::new(None) };
}

#[unsafe(no_mangle)]
pub fn reserve(len: usize) -> *mut u8 {
    BUFFER.with_borrow_mut(|bytes| {
        bytes.resize(len, 0);
        bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub fn pointer() -> *const u8 {
    BUFFER.with_borrow(|bytes| bytes.as_ptr())
}

#[unsafe(no_mangle)]
pub fn length() -> usize {
    BUFFER.with_borrow(Vec::len)
}

fn receive<T: DeserializeOwned>() -> T {
    BUFFER.with_borrow(|bytes| postcard::from_bytes(bytes).expect("Invalid Search message"))
}

fn send(value: impl Serialize) {
    BUFFER.set(postcard::to_allocvec(&value).unwrap());
}

fn coordinator<R>(f: impl FnOnce(&mut CoordinatorState) -> R) -> R {
    COORDINATOR.with_borrow_mut(|state| f(state.as_mut().unwrap()))
}

// The JS codec sends only ordinary stats for grouped Searches. Reinsert
// the set reads without changing the order used by projection and bounds.
fn restore_sets(search: &mut crate::Search, rules: &crate::SetRules, ids: &[usize]) {
    let Some(&last) = ids.iter().max() else {
        return;
    };
    let mut columns = vec![None; last + 1];
    for (&id, &key) in ids.iter().zip(&search.set_keys) {
        columns[id] = Some(key);
    }
    let Some(row) = search.candidates.iter().flatten().next() else {
        return;
    };
    let width = row.len() + ids.len();
    let stats: Vec<_> = (0..width)
        .filter(|i| !search.set_keys.contains(i))
        .collect();
    for (slot, rows) in search.candidates.iter_mut().enumerate() {
        for (rank, row) in rows.iter_mut().enumerate() {
            row.resize(width, 0.);
            for (i, &key) in stats.iter().enumerate().rev() {
                row[key] = row[i];
            }
            for &key in &search.set_keys {
                row[key] = 0.;
            }
            if slot > 0
                && let Some(&Some(key)) = columns.get(rules.sets[slot - 1][rank])
            {
                row[key] = 1.;
            }
        }
    }
}

// Postcard layout written by the Search codec before set restoration.
type SearchInput = (
    crate::Search,
    Vec<Vec<usize>>,
    Option<(crate::SetRules, Vec<usize>)>,
);

#[unsafe(no_mangle)]
pub fn prepare(count: usize) -> isize {
    COORDINATOR.set(None);
    let (mut search, groups, rules): SearchInput = receive();
    let rules = rules.map(|(rules, ids)| {
        restore_sets(&mut search, &rules, &ids);
        rules
    });
    let result = if !groups.is_empty() {
        CoordinatorState::prepare_engines(search, rules, groups)
    } else if let Some(rules) = rules {
        CoordinatorState::prepare_grouped(search, rules, false)
    } else {
        CoordinatorState::prepare(search)
    };
    match result {
        Ok(mut state) => {
            let workers = state.set_workers(count);
            send(state.init_payload());
            COORDINATOR.set(Some(state));
            workers as isize
        }
        Err(msg) => {
            BUFFER.set(msg.as_bytes().to_vec());
            -1
        }
    }
}

#[unsafe(no_mangle)]
pub fn next_assignment(id: usize) -> bool {
    if let Some(work) = coordinator(|state| state.next_assignment(id)) {
        send(work);
        true
    } else {
        false
    }
}

#[unsafe(no_mangle)]
pub fn on_worker_progress(id: usize) -> bool {
    let update: crate::Update = receive();
    let idle = update.idle;
    coordinator(|state| state.on_worker_progress(id, update));
    idle
}

#[unsafe(no_mangle)]
pub fn snapshot() {
    coordinator(|state| send((state.progress(), state.builds())));
}

#[unsafe(no_mangle)]
pub fn init() {
    WORKER.set(None);
    UPDATE.set(crate::Update::default());
    WORKER.set(Some(WorkerState::init(receive::<crate::WorkerInit>())));
}

#[unsafe(no_mangle)]
pub fn add_work() {
    WORKER.with_borrow_mut(|state| {
        state
            .as_mut()
            .unwrap()
            .add_work(receive::<crate::Assignment>())
    });
}

#[unsafe(no_mangle)]
pub fn step_slice(budget: usize) -> u8 {
    UPDATE.with_borrow_mut(|update| {
        WORKER.with_borrow_mut(|state| {
            let worker = state.as_mut().unwrap();
            let best = worker.best_score_bits();
            worker.advance(budget, update);
            if update.idle {
                1
            } else if worker.best_score_bits() != best {
                2
            } else {
                0
            }
        })
    })
}

#[unsafe(no_mangle)]
pub fn flush() {
    let mut update = UPDATE.take();
    WORKER.with_borrow_mut(|state| state.as_mut().unwrap().report(&mut update));
    send(update);
}

#[unsafe(no_mangle)]
pub fn cutoff() -> f64 {
    coordinator(|state| state.cutoff())
}

#[unsafe(no_mangle)]
pub fn finished() -> bool {
    coordinator(|state| state.progress().remaining == 0)
}

#[unsafe(no_mangle)]
pub fn request_steal() -> isize {
    coordinator(|state| state.request_steal().map_or(-1, |id| id as isize))
}

#[unsafe(no_mangle)]
pub fn on_stolen_work(id: usize) {
    coordinator(|state| state.on_stolen_work(id, receive()));
}

#[unsafe(no_mangle)]
pub fn steal() {
    WORKER.with_borrow_mut(|state| send(state.as_mut().unwrap().steal()));
}

#[unsafe(no_mangle)]
pub fn raise_cutoff(cutoff: f64) {
    WORKER.with_borrow_mut(|state| state.as_mut().unwrap().raise_cutoff(cutoff));
}

#[unsafe(no_mangle)]
pub fn stop() {
    coordinator(CoordinatorState::stop);
}
