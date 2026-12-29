use zzz_search::{CoordinatorState, WorkerState};

pub fn worker(state: &CoordinatorState) -> WorkerState {
    let bytes = postcard::to_allocvec(state.init_payload()).unwrap();
    WorkerState::init(postcard::from_bytes::<zzz_search::WorkerInit>(&bytes).unwrap())
}

pub fn finish(state: &mut CoordinatorState, total: u64, budget: usize) {
    let mut worker = worker(state);
    while let Some(work) = state.next_assignment(0) {
        worker.add_work(work);
        loop {
            let update = worker.step_slice(budget);
            let idle = update.idle;
            state.on_worker_progress(0, update);
            let p = state.progress();
            assert_eq!(p.computed + p.skipped + p.remaining, total);
            if idle {
                break;
            }
        }
    }
    let p = state.progress();
    assert_eq!(p.total, total);
    assert_eq!(p.remaining, 0);
    assert_eq!(p.computed + p.skipped, total);
}
