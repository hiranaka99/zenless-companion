mod columns;
pub(crate) use columns::Columns;

use crate::{
    Search, Work,
    bounds::Range,
    budget::Budgets,
    grouped::Different,
    product::{Prefix, Products},
};

pub(crate) const PREFIX_THRESHOLD: u64 = 4;

pub(crate) enum Batch {
    Skip(u64),
    Score { first: usize, size: usize },
}

/// Resumable depth-first traversal of one product. Traversal order is
/// independent of the order in which the graph sums its stat columns.
pub(crate) struct Cursor {
    work: Work,
    order: Vec<usize>,
    suffix: Vec<u64>,
    different: Option<Different>,
    partners: Vec<u64>,
    pair_depths: [usize; 2],
    steps: Vec<usize>,
    products: Option<Products<Prefix>>,
    pub columns: Columns,
    depth: usize,
    positions: Vec<usize>,
    ids: Vec<usize>,
    pub remaining: u64,
}

impl Cursor {
    pub fn new(
        mut different: Option<Different>,
        work: Work,
        order: Vec<usize>,
        search: &Search,
        values: &[Range],
        products: Option<Products<Prefix>>,
        columns: Columns,
    ) -> Self {
        // A prefix before either off-slot contains every legal pair. In
        // between them, multiply only by the partners of the chosen item.
        // Neither the priority order nor a singleton changes this rule.
        let mut pair_depths = [usize::MAX; 2];
        let mut partners = vec![];
        if let Some(pair) = &mut different {
            pair_depths = pair
                .slots
                .map(|slot| order.iter().position(|&s| s == slot).unwrap());
            if pair_depths[0] > pair_depths[1] {
                pair_depths.swap(0, 1);
                pair.slots.swap(0, 1);
                pair.sets.swap(0, 1);
            }
            partners = pair.partners(&work).collect();
        }
        let mut suffix = vec![0; order.len()];
        let mut remaining = 1;
        for (i, &slot) in order.iter().enumerate().rev() {
            suffix[i] = remaining;
            if i == pair_depths[0] {
                remaining *= partners.iter().sum::<u64>();
            } else if i != pair_depths[1] {
                remaining *= work.slots[slot].len() as u64;
            }
        }
        // The worker keeps one cursor live. Invariant values remain in its
        // scratch buffer until this cursor finishes, even across slices.
        debug_assert_eq!(products.is_some(), remaining > PREFIX_THRESHOLD);
        let mut steps = Vec::new();
        if products.is_some() {
            let mut active = vec![false; values.len()];
            for &root in &search.graph.roots {
                active[root] = true
            }
            for (i, node) in search.graph.nodes.iter().enumerate().rev() {
                if active[i] && !values[i].fixed() {
                    steps.push(i);
                    for &arg in node.inputs() {
                        active[arg] = true
                    }
                }
            }
            steps.reverse();
        }
        let positions = vec![0; order.len()];
        let ids = positions.clone();
        Self {
            work,
            order,
            suffix,
            partners,
            pair_depths,
            different,
            steps,
            products,
            columns,
            depth: 0,
            positions,
            ids,
            remaining,
        }
    }

    /// Give away a suffix of the outermost unfinished loop. All earlier
    /// loops are on their last item, so the donor will never need the
    /// removed rows (or a new suffix bound) under another prefix.
    pub fn steal(&mut self) -> Option<Work> {
        for d in 0..=self.depth {
            let slot = self.order[d];
            let end = self.work.slots[slot].len();
            let available = end - self.positions[d];
            if available == 0 {
                continue;
            }
            let at = end - available.div_ceil(2);
            let mut work = self.work.clone();
            for &i in &self.order[..d] {
                work.slots[i] = vec![self.ids[i]];
            }
            work.slots[slot].drain(..at);
            let count = work.legal_count(self.different.as_ref());
            if count == 0 || count == self.remaining {
                return None;
            }
            self.remaining -= count;
            self.work.slots[slot].truncate(at);
            return Some(work);
        }
        None
    }

    pub fn read(&self, key: usize, first: usize) -> crate::score::Quad {
        self.columns.score(key, &self.positions, first)
    }

    pub fn restore(&self, position: usize, ids: &mut [usize]) {
        ids.copy_from_slice(&self.ids);
        let slot = self.order[self.depth];
        ids[slot] = self.work.slots[slot][position];
    }

    /// Stop at a change of prefix or a gap in the legal partners. The
    /// scorer can always load consecutive lanes from each inner column.
    pub fn next(
        &mut self,
        search: &Search,
        cutoff: f64,
        budgets: &Budgets,
        values: &mut [Range],
        limit: usize,
    ) -> Batch {
        loop {
            let d = self.depth;
            let i = self.order[d];
            let slot = &self.work.slots[i];
            if self.positions[d] == slot.len() {
                self.positions[d] = 0;
                self.depth -= 1;
                continue;
            }
            let id = slot[self.positions[d]];
            self.positions[d] += 1;
            self.ids[i] = id;
            let mut count = self.suffix[d];
            if let Some(pair) = &self.different {
                let [a, b] = pair.slots;
                if i == b && pair.sets[0][self.ids[a]] == pair.sets[1][id] {
                    continue;
                }
                let [first, second] = self.pair_depths;
                if first <= d && d < second {
                    count *= self.partners[self.positions[first] - 1];
                    if count == 0 {
                        continue;
                    }
                }
            }
            if d + 1 == self.order.len() {
                let first = self.positions[d] - 1;
                let mut end = slot.len().min(first + limit);
                if let Some(pair) = &self.different
                    && i == pair.slots[1]
                {
                    let forbidden = pair.sets[0][self.ids[pair.slots[0]]];
                    if let Some(gap) = slot[first..end]
                        .iter()
                        .position(|&id| pair.sets[1][id] == forbidden)
                    {
                        end = first + gap;
                    }
                }
                self.positions[d] = end;
                let size = end - first;
                self.remaining -= size as u64;
                return Batch::Score { first, size };
            }
            if count > 1
                && let Some(products) = &mut self.products
                && products.rejects(d, self.positions[d] - 1, cutoff, &search.minimum)
            {
                self.remaining -= count;
                return Batch::Skip(count);
            }
            self.columns.descend(d, &self.positions);
            if count > 1 && slot.len() > 1 && self.products.is_some() {
                search
                    .graph
                    .evaluate_with(values, budgets, self.steps.iter().copied(), |key| {
                        self.columns.bound(key, d + 1, &self.positions)
                    });
                if !search.feasible(values, cutoff) {
                    self.remaining -= count;
                    return Batch::Skip(count);
                }
            }
            self.depth += 1;
        }
    }
}
