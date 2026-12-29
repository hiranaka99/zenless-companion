use crate::{
    Assignment, Build, Search, SetRules, Update, Work, WorkerInit,
    bounds::{Range, SlotRanges},
    budget::Budgets,
    engines::Engines,
};

pub(crate) struct PreparedSearch {
    pub init: WorkerInit,
    pub pending: Assignment,
    pub total: u64,
    pub budgets: Budgets,
}

pub struct CoordinatorState {
    init: WorkerInit,
    schedule: Schedule,
    pending: Option<Assignment>,
    engines: Option<Engines>,
    progress: Progress,
    best: Vec<Build>,
    worker_bests: std::collections::BTreeMap<usize, Vec<Build>>,
}

#[derive(Default, serde::Serialize)]
pub struct Progress {
    pub computed: u64,
    pub failed: u64,
    pub skipped: u64,
    pub remaining: u64,
    pub total: u64,
}

impl CoordinatorState {
    pub fn prepare(search: Search) -> Result<Self, &'static str> {
        Self::prepare_with_basis(search, false)
    }

    fn validate(search: &Search) -> Result<(), &'static str> {
        if search.top_n == 0
            || search.candidates.is_empty()
            || search.minimum.is_empty()
            || search.minimum.len() != search.graph.roots.len()
        {
            return Err("Invalid Search dimensions");
        }
        Ok(())
    }

    pub fn prepare_grouped(
        search: Search,
        rules: SetRules,
        shared: bool,
    ) -> Result<Self, &'static str> {
        Self::validate(&search)?;
        Self::new(rules.prepare(search, shared, None)?, None)
    }

    pub fn prepare_with_basis(search: Search, shared: bool) -> Result<Self, &'static str> {
        Self::validate(&search)?;
        Self::new(Self::unrestricted(search, shared)?, None)
    }

    fn unrestricted(mut search: Search, shared: bool) -> Result<PreparedSearch, &'static str> {
        let total = search
            .candidates
            .iter()
            .try_fold(1u64, |count, slot| count.checked_mul(slot.len() as u64))
            .ok_or("Too many combinations")?;
        let mut pending = (total > 0).then(|| Work {
            slots: search
                .candidates
                .iter()
                .map(|slot| (0..slot.len()).collect())
                .collect(),
        });
        let mut budgets = Budgets::default();
        if let Some(work) = &mut pending {
            if shared {
                search.normalize_shared(work);
                let mut ranges = search.ranges(work);
                search.filter(work, &mut ranges, f64::NEG_INFINITY);
            } else {
                search.normalize(work);
            }
            if work.count() != 0 {
                budgets = Budgets::new(&search);
                let mut bounds = vec![Range::UNKNOWN; search.graph.nodes.len()];
                let ranges = search.ranges(work);
                search.graph.bounds(&ranges, &mut bounds, &budgets);
                if !search.feasible(&bounds, search.minimum[0]) {
                    work.slots[0].clear();
                } else if shared {
                    // The shared basis is fixed. Compare across the full
                    // inventory before workers see only their partitions.
                    search.prune_dominated(work, &bounds, &ranges, None);
                }
            }
            if work.count() == 0 {
                pending = None;
            }
        }
        Ok(PreparedSearch {
            init: search.into(),
            pending: pending.map(Assignment::from).unwrap_or_default(),
            total,
            budgets,
        })
    }

    /// Original first-slot ranks by configuration. Equal copies share one
    /// representative, but each returned build uses its actual inventory ID.
    pub fn prepare_engines(
        mut search: Search,
        rules: Option<SetRules>,
        groups: Vec<Vec<usize>>,
    ) -> Result<Self, &'static str> {
        Self::validate(&search)?;
        let single = groups.len() == 1;
        let mut engines = Engines::new(&search, groups)?;
        // A single configuration uses the ordinary scoring basis, even
        // when there are multiple copies. Only distinct choices are deferred.
        let copies = search.candidates[0].len() as u64;
        if single {
            search.candidates[0].truncate(1);
        }
        let mut prepared = match rules {
            Some(rules) => rules.prepare(search, !single, (!single).then_some(&mut engines))?,
            None => Self::unrestricted(search, !single)?,
        };
        if single {
            prepared.total = prepared
                .total
                .checked_mul(copies)
                .ok_or("Too many combinations")?;
            return Self::new(prepared, Some(engines));
        }
        if let Some(work) = &prepared.pending.work {
            engines.bound(
                &prepared.init.search,
                work,
                work.count() / work.slots[0].len() as u64,
                &prepared.budgets,
            );
        }
        engines.template = std::mem::take(&mut prepared.pending);
        Self::new(prepared, Some(engines))
    }

    fn new(prepared: PreparedSearch, engines: Option<Engines>) -> Result<Self, &'static str> {
        let PreparedSearch {
            init,
            pending,
            total,
            budgets,
        } = prepared;
        let count = pending.count();
        let deferred: u64 = engines
            .iter()
            .flat_map(|e| &e.choices)
            .map(|c| c.count)
            .sum();
        let remaining = count + deferred;
        // Match Game-opt: only the post-pruning counter used to detect
        // completion must be a safe integer in JavaScript.
        if remaining >= 1 << 53 {
            return Err("Too many combinations");
        }
        Ok(Self {
            init,
            schedule: Schedule {
                budgets,
                ..Default::default()
            },
            pending: (count > 0).then_some(pending),
            engines,
            best: vec![],
            worker_bests: Default::default(),
            progress: Progress {
                remaining,
                skipped: total - remaining,
                total,
                ..Default::default()
            },
        })
    }

    pub fn cutoff(&self) -> f64 {
        let search = &self.init.search;
        if self.best.len() == search.top_n {
            self.best[search.top_n - 1].value
        } else {
            search.minimum[0]
        }
    }

    pub fn init_payload(&self) -> &WorkerInit {
        &self.init
    }

    pub fn set_workers(&mut self, count: usize) -> usize {
        let mut count = self.progress.remaining.min(count as u64) as usize;
        // A varying table index can become fixed for each engine.
        // Unordered JS insertion cannot merge independently truncated lists.
        let ordered_choices = self
            .engines
            .as_ref()
            .is_some_and(|e| !e.choices.is_empty() && !e.may_score_nan);
        if count > 0 && !ordered_choices && self.init.search.may_score_nan(&self.schedule.budgets) {
            self.schedule.unordered = true;
            count = 1;
        }
        self.schedule.workers.resize_with(count, Seat::default);
        count
    }

    /// Freeze dispatch while accepting the final slices already in flight.
    pub fn stop(&mut self) {
        self.schedule.stopped = true;
    }

    pub fn next_assignment(&mut self, worker: usize) -> Option<Assignment> {
        if self.schedule.stopped
            || (!self.schedule.workers.is_empty() && worker >= self.schedule.workers.len())
        {
            return None;
        }
        if let Some(seat) = self.schedule.workers.get(worker)
            && (seat.active || seat.requested)
        {
            return None;
        }
        let cutoff = self.cutoff();
        if self.schedule.queue.is_empty() {
            let batch = self.next_batch(cutoff)?;
            self.schedule.partition(batch);
        }
        let mut batch = self.schedule.queue.pop()?;
        if !batch.groups.is_empty() {
            self.schedule
                .delivered
                .entry(worker)
                .or_default()
                .attach(&mut batch, &self.init.tables);
        }
        if let Some(seat) = self.schedule.workers.get_mut(worker) {
            seat.remaining = batch.count();
            seat.active = true;
            seat.declined = false;
        }
        batch.cutoff = Some(cutoff);
        Some(batch)
    }

    /// At most one reply in flight per donor, and one request per idle
    /// worker. A worker can finish before the request reaches its port.
    pub fn request_steal(&mut self) -> Option<usize> {
        if self.schedule.stopped {
            return None;
        }
        let workers = &mut self.schedule.workers;
        let idle = workers.iter().filter(|w| !w.active && !w.requested).count();
        if workers.iter().filter(|w| w.requested).count() >= idle {
            return None;
        }
        let (id, donor) = workers
            .iter_mut()
            .enumerate()
            .filter(|(_, w)| w.remaining >= 4096 && !w.requested && !w.declined)
            .max_by_key(|(_, w)| w.remaining)?;
        donor.requested = true;
        Some(id)
    }

    pub fn on_stolen_work(&mut self, worker: usize, work: Option<Assignment>) {
        let donor = &mut self.schedule.workers[worker];
        donor.requested = false;
        donor.declined = work.is_none();
        if let Some(batch) = work {
            donor.remaining -= batch.count();
            self.schedule.queue.push(batch);
            self.schedule
                .prune(&self.init.search, self.cutoff(), &mut self.progress);
        }
    }

    fn next_batch(&mut self, cutoff: f64) -> Option<Assignment> {
        if let Some(batch) = self.pending.take() {
            return Some(batch);
        }
        let engines = self.engines.as_mut()?;
        let template = &engines.template;
        while let Some(choice) = engines.choices.pop() {
            if let Some(plan) = &mut engines.prepared {
                let batch = plan.expand(
                    &self.init.search,
                    &mut self.init.tables,
                    template.groups.clone(),
                    Some(&choice),
                    cutoff,
                );
                let skipped =
                    choice.count - batch.groups.iter().map(|group| group.count).sum::<u64>();
                self.progress.skipped += skipped;
                self.progress.remaining -= skipped;
                if !batch.groups.is_empty() {
                    return Some(batch);
                }
            } else {
                let mut work = template.work.clone()?;
                work.slots[0] = vec![choice.id];
                return Some(work.into());
            }
        }
        None
    }

    pub fn on_worker_progress(&mut self, worker: usize, update: Update) {
        if let Some(seat) = self.schedule.workers.get_mut(worker) {
            seat.remaining -= update.computed + update.skipped;
            seat.active = !update.idle;
            seat.declined = false;
        }
        let p = &mut self.progress;
        p.computed += update.computed;
        p.failed += update.failed;
        p.skipped += update.skipped;
        p.remaining -= update.computed + update.skipped;
        if let Some(builds) = update.builds {
            let old = self.cutoff();
            let top_n = self.init.search.top_n;
            let builds = match &self.engines {
                Some(engines) => engines.restore(builds, top_n),
                None => builds,
            };
            self.worker_bests.insert(worker, builds);
            self.best.clear();
            self.best
                .extend(self.worker_bests.values().flatten().cloned());
            if self.worker_bests.len() > 1 {
                crate::engines::rank(&mut self.best, top_n);
            }
            let cutoff = self.cutoff();
            if cutoff <= old {
                return;
            }
            self.schedule
                .prune(&self.init.search, cutoff, &mut self.progress);
            if let Some(engines) = &mut self.engines {
                let n = engines.choices.partition_point(|c| c.upper < cutoff);
                for choice in engines.choices.drain(..n) {
                    self.progress.skipped += choice.count;
                    self.progress.remaining -= choice.count;
                }
            }
        }
    }

    pub fn builds(&self) -> &[Build] {
        &self.best
    }

    pub fn progress(&self) -> &Progress {
        &self.progress
    }
}

impl Assignment {
    fn count(&self) -> u64 {
        self.work
            .as_ref()
            .map_or_else(|| self.groups.iter().map(|g| g.count).sum(), Work::count)
    }
}

#[derive(Default)]
struct Seat {
    active: bool,
    remaining: u64,
    requested: bool,
    declined: bool,
}

#[derive(Default)]
struct Schedule {
    budgets: Budgets,
    bounds: Vec<Range>,
    ranges: SlotRanges,
    stopped: bool,
    unordered: bool,
    workers: Vec<Seat>,
    delivered: std::collections::HashMap<usize, crate::grouped::Delivered>,
    queue: Vec<Assignment>,
}

impl Schedule {
    fn prune(&mut self, search: &Search, cutoff: f64, progress: &mut Progress) {
        self.queue.retain_mut(|a| {
            if let Some(work) = &a.work {
                self.bounds.resize(search.graph.nodes.len(), Range::UNKNOWN);
                self.ranges.resize_with(work.slots.len(), Vec::new);
                for (i, ids) in work.slots.iter().enumerate() {
                    search.fill_ranges(i, ids, &mut self.ranges[i]);
                }
                search
                    .graph
                    .bounds(&self.ranges, &mut self.bounds, &self.budgets);
                if !search.feasible(&self.bounds, cutoff) {
                    let count = work.count();
                    progress.skipped += count;
                    progress.remaining -= count;
                    return false;
                }
                return true;
            }
            a.groups.retain(|group| {
                if group.upper < cutoff {
                    progress.skipped += group.count;
                    progress.remaining -= group.count;
                    false
                } else {
                    true
                }
            });
            !a.groups.is_empty()
        });
    }

    fn partition(&mut self, batch: Assignment) {
        if self.workers.len() > 1 && !batch.groups.is_empty() {
            // The queue and workers both pop the highest upper bound first.
            // Give each worker a chance to establish a cutoff immediately.
            let mut groups = batch.groups;
            let rest = groups.len().saturating_sub(self.workers.len());
            let first = groups.split_off(rest);
            let budget = groups
                .iter()
                .map(|group| group.count)
                .sum::<u64>()
                .div_ceil(self.workers.len() as u64 * 8);
            let mut chunk = Assignment::default();
            let mut count = 0;
            for group in groups {
                if count > 0 && count + group.count > budget {
                    self.queue.push(std::mem::take(&mut chunk));
                    count = 0;
                }
                count += group.count;
                chunk.groups.push(group);
            }
            if count > 0 {
                self.queue.push(chunk);
            }
            self.queue.extend(first.into_iter().map(|group| Assignment {
                groups: vec![group],
                ..Default::default()
            }));
            return;
        }
        self.queue.push(batch);
        // Preserve the original traversal for non-orderable JS scores.
        while !self.unordered && self.queue.len() < self.workers.len() * 4 {
            let Some((index, work)) = self
                .queue
                .iter_mut()
                .enumerate()
                .filter_map(|(i, a)| Some((i, a.work.as_mut()?)))
                .max_by_key(|(_, w)| w.count())
            else {
                break;
            };
            let slot = work
                .slots
                .iter()
                .enumerate()
                .max_by_key(|(_, ids)| ids.len())
                .unwrap()
                .0;
            let size = work.slots[slot].len();
            if size < 2 {
                break;
            }
            let tail = work.slots[slot].split_off(size.div_ceil(2));
            let mut other = work.clone();
            other.slots[slot] = tail;
            self.queue.insert(index + 1, other.into());
        }
    }
}
