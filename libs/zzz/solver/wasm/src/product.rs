//! Bound the product without changing the arithmetic used for scoring.
//! Project the sum of midpoint-normalized factors onto each candidate, so
//! incompatible maxima in one slot cannot both contribute to the bound.
use crate::{
    Graph, Node, Search, Work,
    bounds::{Range, SlotRanges},
    grouped::ListId,
};

fn add(a: f64, b: f64) -> f64 {
    (a + b).next_up()
}
fn mul(a: f64, b: f64) -> f64 {
    (a * b).next_up()
}

// One ULP of the rounded result bounds a single binary64 rounding,
// including subnormals. Nonfinite intermediates disable the projection.
fn error(x: f64) -> f64 {
    x.abs().next_up() - x.abs()
}

#[derive(Default)]
struct Linear {
    offset: f64,
    terms: Vec<(usize, f64)>,
    bonuses: Vec<Bonus>,
    maxima: std::collections::HashMap<ListId, f64>,
}

struct Bonus {
    key: usize,
    pair: f64,
    four: f64,
}

impl Linear {
    fn shift(&mut self, x: f64) {
        self.offset = add(self.offset, x)
    }

    fn contribution(&self, row: &[f64]) -> f64 {
        self.terms
            .iter()
            .fold(0., |sum, &(key, w)| add(sum, mul(row[key], w)))
    }

    fn support(&mut self, search: &Search, slots: &[&[usize]], lists: Option<&[ListId]>) -> f64 {
        let mut free = [f64::NEG_INFINITY; 8];
        let mut sets = vec![[f64::NEG_INFINITY; 8]; self.bonuses.len()];
        for (slot, ids) in slots.iter().enumerate() {
            let cache_key = lists.filter(|_| sets.is_empty()).map(|ids| ids[slot]);
            if let Some(key) = cache_key
                && let Some(&v) = self.maxima.get(&key)
            {
                free[slot] = v;
                continue;
            }
            for &id in *ids {
                let row = &search.candidates[slot][id];
                let value = self.contribution(row);
                if !value.is_finite() {
                    return f64::INFINITY;
                }
                free[slot] = free[slot].max(value);
                let mut found = false;
                for (bonus, choices) in self.bonuses.iter().zip(&mut sets) {
                    match row[bonus.key] {
                        0. => {}
                        1. if !found => {
                            found = true;
                            choices[slot] = choices[slot].max(value);
                        }
                        // The subset relaxation requires one-hot reads.
                        _ => return f64::INFINITY,
                    }
                }
            }
            if let Some(key) = cache_key {
                self.maxima.insert(key, free[slot]);
            }
        }
        let free = &free[..slots.len()];
        if sets.is_empty() {
            free.iter().copied().fold(self.offset, add)
        } else {
            add(self.offset, self.budget_maximum(free, &sets))
        }
    }

    // Partition a mask into free slots, pairs and fours (which include
    // their own pair). Reusing a set in disjoint subsets only relaxes the
    // constraint. The free slots cover singletons, fifths and sixths.
    fn budget_maximum(&self, free: &[f64], sets: &[[f64; 8]]) -> f64 {
        let mut best = [0.; 256];
        let last = (1usize << free.len()) - 1;
        for mask in 1..=last {
            let bit = mask.isolate_lowest_one();
            let mut upper = add(free[bit.trailing_zeros() as usize], best[mask ^ bit]);
            let size = mask.count_ones();
            if size == 2 || size == 4 {
                for (bonus, choices) in self.bonuses.iter().zip(sets) {
                    let mut value = bonus.pair;
                    if size == 4 {
                        value = add(value, bonus.four)
                    }
                    let mut remaining = mask;
                    while remaining != 0 {
                        let term = choices[remaining.trailing_zeros() as usize];
                        if term == f64::NEG_INFINITY {
                            value = f64::NEG_INFINITY;
                            break;
                        }
                        value = add(value, term);
                        remaining &= remaining - 1;
                    }
                    upper = upper.max(value);
                }
            }
            let mut sub = (mask - 1) & mask;
            while sub != 0 {
                if sub & bit != 0 {
                    upper = upper.max(add(best[sub], best[mask ^ sub]))
                }
                sub = (sub - 1) & mask;
            }
            best[mask] = upper;
        }
        best[last]
    }
}

struct Projection<'a> {
    graph: &'a Graph,
    slots: &'a SlotRanges,
    values: &'a [Range],
    steps: usize,
    corrections: Vec<Envelope>,
}

impl Projection<'_> {
    // For nonnegative x,y, xy <= t² with t = (kx + y/k)/2. Use the
    // McCormick upper envelope of t*t, tightening the high endpoint
    // with the maximum achievable on the actual candidates.
    fn bilinear(&mut self, a: usize, b: usize, w: f64, form: &mut Linear) -> Option<()> {
        let x = self.values[a];
        let y = self.values[b];
        let k = ((y.lo + y.hi) / (x.lo + x.hi)).sqrt();
        if !(1e-5..=1e5).contains(&k) {
            return None;
        }
        let p = k * 0.5;
        let q = (0.5 / k).next_up();
        let low = ((p * x.lo).next_down() + (q * y.lo).next_down())
            .next_down()
            .max(0.);
        let high = add(mul(p, x.hi), mul(q, y.hi));
        let slope = w * (low + (high - low) * 0.65);
        let mut t = Linear::default();
        let before = self.corrections.len();
        self.project(a, p, &mut t)?;
        self.project(b, q, &mut t)?;
        // Only affine inputs are supported inside an envelope.
        if self.corrections.len() != before {
            return None;
        }
        self.project(a, mul(slope, p), form)?;
        self.project(b, mul(slope, q), form)?;
        self.corrections.push(Envelope {
            t,
            low,
            high,
            slope,
            w,
        });
        Some(())
    }

    fn magnitude(&self, id: usize) -> f64 {
        let r = self.values[id];
        r.lo.abs().max(r.hi.abs())
    }

    /// Append an upper estimate of weight times the *evaluated* node.
    /// Include the rounding of the original additions, even on cancellation.
    fn project(&mut self, id: usize, w: f64, form: &mut Linear) -> Option<()> {
        self.steps += 1;
        if self.steps > 512 || !w.is_finite() {
            return None;
        }
        let r = self.values[id];
        if !(r.lo >= -1e20 && r.hi <= 1e20) {
            return None;
        }
        if r.fixed() {
            form.shift(mul(w, r.lo));
            return Some(());
        }
        match &self.graph.nodes[id] {
            Node::Read(key) => {
                let mut size = 0.;
                for slot in self.slots {
                    let v = slot[*key];
                    size = add(size, v.lo.abs().max(v.hi.abs()));
                    form.shift(mul(w.abs(), error(size)));
                }
                form.terms.push((*key, w));
            }
            Node::Sum(args) => {
                let mut size = 0.;
                for &arg in args {
                    self.project(arg, w, form)?;
                    size = add(size, self.magnitude(arg));
                    form.shift(mul(w.abs(), error(size)));
                }
            }
            Node::SumFrac([x, y]) if w > 0. => {
                let numerator = self.values[*x];
                let x = numerator.lo;
                let Range { lo, hi } = self.values[*y];
                if !numerator.fixed() || !(1e-10..=1e20).contains(&x) || !(lo >= 0. && hi <= 1e20) {
                    return None;
                }
                // The secant bounds convex x/(x+y). For the rounded slope
                // the maximum residual is still at an endpoint. Four epsilons
                // cover the evaluated denominator and division (0 < f <= 1).
                let slope = w * x / ((x + lo) * (x + hi));
                let residual =
                    |t: f64| add(mul(w, (x / (x + t).next_down()).next_up()), mul(slope, t));
                form.shift(residual(lo).max(residual(hi)));
                form.shift(mul(w, 4. * f64::EPSILON));
                self.project(*y, -slope, form)?;
            }
            Node::Threshold([x, y, on, off]) => {
                if let Node::Read(key) = self.graph.nodes[*x]
                    && self.values[*y].fixed()
                    && matches!(self.values[*y].lo, 2. | 4.)
                    && self.values[*off].fixed()
                    && self.values[*off].lo == 0.
                {
                    let gate = self.values[*on];
                    let value = mul(w, if w >= 0. { gate.hi } else { gate.lo });
                    if !value.is_finite() {
                        return None;
                    }
                    let index = form
                        .bonuses
                        .iter()
                        .position(|b| b.key == key)
                        .unwrap_or_else(|| {
                            form.bonuses.push(Bonus {
                                key,
                                pair: 0.,
                                four: 0.,
                            });
                            form.bonuses.len() - 1
                        });
                    let bonus = &mut form.bonuses[index];
                    let term = if self.values[*y].lo == 2. {
                        &mut bonus.pair
                    } else {
                        &mut bonus.four
                    };
                    *term = add(*term, value.max(0.));
                } else {
                    form.shift(mul(w, if w >= 0. { r.hi } else { r.lo }));
                }
            }
            Node::Min(args) if w > 0. => {
                self.project(*args.iter().find(|&&i| !self.values[i].fixed())?, w, form)?;
            }
            Node::Prod(args) if args.len() == 2 => {
                let (a, b) = if self.values[args[0]].fixed() {
                    (args[0], args[1])
                } else {
                    (args[1], args[0])
                };
                if !self.values[a].fixed() {
                    if !(w > 0. && self.values[a].lo >= 0. && self.values[b].lo >= 0.) {
                        return None;
                    }
                    form.shift(mul(w, error(self.magnitude(id))));
                    return self.bilinear(a, b, w, form);
                }
                let scale = w * self.values[a].lo;
                form.shift(mul(w.abs(), error(self.magnitude(id))));
                form.shift(mul(error(scale), self.magnitude(b)));
                self.project(b, scale, form)?;
            }
            _ => return None,
        }
        Some(())
    }
}

struct Envelope {
    t: Linear,
    low: f64,
    high: f64,
    slope: f64,
    w: f64,
}

pub(crate) struct Product {
    corrections: Vec<Envelope>,
    form: Linear,
    scale: Scale,
}

struct Scale {
    multiplier: f64,
    factors: usize,
    rounding: f64,
}

impl Product {
    fn new(graph: &Graph, id: usize, slots: &SlotRanges, values: &[Range]) -> Option<Self> {
        let Node::Prod(args) = &graph.nodes[id] else {
            return None;
        };
        // Before normalization a hit count can wrap an entire damage
        // product. Bound the evaluated inner product first. Scaling its
        // rounding allowance alone would miss the outer multiplication.
        if let [a, b] = args[..] {
            let (weight, inner) = if values[a].fixed() { (a, b) } else { (b, a) };
            if values[weight].fixed() && matches!(graph.nodes[inner], Node::Prod(_)) {
                let w = values[weight].lo;
                if !(0.0..=1e20).contains(&w) || !values[id].hi.is_finite() {
                    return None;
                }
                let mut hit = Self::project(graph, graph.nodes[inner].inputs(), slots, values)?;
                hit.scale.multiplier = mul(hit.scale.multiplier, w);
                hit.scale.rounding = add(mul(hit.scale.rounding, w), error(values[id].hi));
                return Some(hit);
            }
        }
        Self::project(graph, args, slots, values)
    }

    fn project(
        graph: &Graph,
        args: &[usize],
        slots: &SlotRanges,
        values: &[Range],
    ) -> Option<Self> {
        if !(2..=16).contains(&args.len()) || slots.len() > 8 {
            return None;
        }
        let mut projection = Projection {
            graph,
            slots,
            values,
            steps: 0,
            corrections: vec![],
        };
        let mut form = Linear::default();
        let mut factors = 0;
        let mut multiplier = 1.;
        let mut rounding = 0.;
        let mut high = 1.;
        for &id in args {
            let r = values[id];
            if !(r.lo >= 0. && r.hi <= 1e20) {
                return None;
            }
            // Propagate the rounding of each multiplication in operand order.
            high = mul(high, r.hi);
            rounding = add(mul(rounding, r.hi), error(high));
            if r.fixed() {
                multiplier = mul(multiplier, r.hi);
                continue;
            }
            let anchor = (r.lo + r.hi) * 0.5;
            if !(1e-10..=1e10).contains(&anchor) {
                return None;
            }
            projection.project(id, (1. / anchor).next_up(), &mut form)?;
            multiplier = mul(multiplier, anchor);
            factors += 1;
        }
        if !(2..=8).contains(&factors) || !rounding.is_finite() {
            return None;
        }
        Some(Self {
            corrections: projection.corrections,
            form,
            scale: Scale {
                multiplier,
                factors,
                rounding,
            },
        })
    }

    fn corrected(
        &mut self,
        mut total: f64,
        search: &Search,
        slots: &[&[usize]],
        lists: Option<&[ListId]>,
    ) -> f64 {
        for env in &mut self.corrections {
            let high = env.high.min(env.t.support(search, slots, lists));
            // Convex residual, so either endpoint is worst.
            let residual = |t| add(mul(env.w, mul(t, t)), mul(-env.slope, t));
            total = add(total, residual(env.low).max(residual(high)));
        }
        total
    }

    fn upper(&mut self, search: &Search, slots: &[&[usize]], lists: Option<&[ListId]>) -> f64 {
        let total = self.form.support(search, slots, lists);
        let total = self.corrected(total, search, slots, lists);
        self.scale.upper(total)
    }
}

impl Scale {
    fn upper(&self, total: f64) -> f64 {
        let mean = (total / self.factors as f64).next_up();
        if !mean.is_finite() || mean < 0. {
            return f64::INFINITY;
        }
        let mut bound = self.multiplier;
        for _ in 0..self.factors {
            bound = mul(bound, mean)
        }
        add(bound, self.rounding)
    }
}

/// One bound per summand. Keeping the original addition order also covers
/// rounding and cancellation between hits. Unsupported terms (including
/// affine reads) keep their inclusive interval upper bound.
struct Root<T = Product>(Vec<(Option<T>, f64)>);

impl Root {
    pub fn new(graph: &Graph, root: usize, slots: &SlotRanges, values: &[Range]) -> Option<Self> {
        let terms = match &graph.nodes[root] {
            Node::Prod(_) => std::slice::from_ref(&root),
            Node::Sum(args) if args.len() <= 32 => args.as_slice(),
            _ => return None,
        };
        if values[root].fixed()
            || !terms
                .iter()
                .any(|&id| matches!(graph.nodes[id], Node::Prod(_)))
        {
            return None;
        }
        let mut result = Vec::with_capacity(terms.len());
        let mut projected = false;
        for &id in terms {
            let hi = values[id].hi;
            if !hi.is_finite() {
                return None;
            }
            let product = Product::new(graph, id, slots, values);
            projected |= product.is_some();
            result.push((product, hi));
        }
        projected.then_some(Self(result))
    }
}

impl<T> Root<T> {
    fn upper(&mut self, mut evaluate: impl FnMut(&mut T) -> f64) -> f64 {
        self.0
            .iter_mut()
            .map(|(product, hi)| product.as_mut().map_or(*hi, |p| hi.min(evaluate(p))))
            .reduce(add)
            .unwrap()
    }
}

/// Index zero ranks builds. Later roots can only rule out work against
/// their own finite minima, even when the ranking cutoff is still -inf.
pub(crate) struct Products<T = Product>(Vec<(usize, Root<T>)>);

impl Products {
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub fn new(graph: &Graph, slots: &SlotRanges, values: &[Range], minimum: &[f64]) -> Self {
        Self(
            graph
                .roots
                .iter()
                .zip(minimum)
                .enumerate()
                .filter_map(|(i, (&root, &min))| {
                    if i != 0 && (!min.is_finite() || values[root].lo >= min) {
                        return None;
                    }
                    Root::new(graph, root, slots, values).map(|bound| (i, bound))
                })
                .collect(),
        )
    }

    pub fn upper(
        &mut self,
        search: &Search,
        slots: &[&[usize]],
        lists: Option<&[ListId]>,
    ) -> Option<f64> {
        let mut score = f64::INFINITY;
        for (i, root) in &mut self.0 {
            let bound = root.upper(|p| p.upper(search, slots, lists));
            if *i == 0 {
                score = bound;
            } else if bound < search.minimum[*i] {
                return None;
            }
        }
        Some(score)
    }

    pub fn prefixes(self, search: &Search, work: &Work, order: &[usize]) -> Products<Prefix> {
        if self.is_empty() {
            return Products(vec![]);
        }
        let slots: Vec<_> = work.slots.iter().map(Vec::as_slice).collect();
        Products(
            self.0
                .into_iter()
                .map(|(i, root)| {
                    let terms = root
                        .0
                        .into_iter()
                        .map(|(product, hi)| {
                            (
                                product.and_then(|p| Prefix::new(p, search, &slots, order)),
                                hi,
                            )
                        })
                        .collect();
                    (i, Root(terms))
                })
                .collect(),
        )
    }
}

/// Keep each projection in traversal order. Truncating the donor's lists
/// during a steal only makes the original suffix maxima more conservative.
pub(crate) struct Prefix {
    scale: Scale,
    contributions: Vec<f64>,
    offsets: [usize; 8],
    suffix: [f64; 8],
    sums: [f64; 9],
}

impl Prefix {
    fn new(
        mut product: Product,
        search: &Search,
        slots: &[&[usize]],
        order: &[usize],
    ) -> Option<Self> {
        let mut sums = [0.; 9];
        sums[0] = product.corrected(product.form.offset, search, slots, None);
        // An unresolved set gate may fire on any prefix. Charge its entire
        // positive bonus once, leaving the subset DP to subtree checks.
        for bonus in &product.form.bonuses {
            sums[0] = add(add(sums[0], bonus.pair), bonus.four);
        }
        let mut offsets = [0; 8];
        let mut suffix = [0.; 8];
        let mut rest = 0.;
        let mut contributions = Vec::with_capacity(slots.iter().map(|s| s.len()).sum());
        for (d, &slot) in order.iter().enumerate().rev() {
            offsets[d] = contributions.len();
            suffix[d] = rest;
            let mut best = f64::NEG_INFINITY;
            for &id in slots[slot] {
                let x = product.form.contribution(&search.candidates[slot][id]);
                if !x.is_finite() {
                    return None;
                }
                best = best.max(x);
                contributions.push(x);
            }
            rest = add(rest, best);
        }
        Some(Self {
            scale: product.scale,
            sums,
            offsets,
            suffix,
            contributions,
        })
    }

    fn upper(&mut self, depth: usize, position: usize) -> f64 {
        let x = self.contributions[self.offsets[depth] + position];
        self.sums[depth + 1] = add(self.sums[depth], x);
        self.scale
            .upper(add(self.sums[depth + 1], self.suffix[depth]))
    }
}

impl Products<Prefix> {
    pub fn rejects(&mut self, depth: usize, position: usize, cutoff: f64, minimum: &[f64]) -> bool {
        self.0.iter_mut().any(|(i, root)| {
            let min = if *i == 0 { cutoff } else { minimum[*i] };
            root.upper(|p| p.upper(depth, position)) < min
        })
    }
}
