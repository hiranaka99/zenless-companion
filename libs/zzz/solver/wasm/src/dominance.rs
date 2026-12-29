//! A replacement must be no worse for the objective and every constraint.
//! Later inventory ranks must also prove a strict gain after rounding.
use crate::{
    Graph, Node, Search, Work,
    bounds::{Range, SlotRanges},
    grouped::Different,
};

const UP: u8 = 1;
const DOWN: u8 = 2;
const BOTH: u8 = UP | DOWN;

fn reverse(dir: u8) -> u8 {
    match dir {
        UP => DOWN,
        DOWN => UP,
        _ => dir,
    }
}

#[derive(Clone, PartialEq, Eq, Hash)]
pub(crate) struct Dominance {
    exact: Vec<usize>,
    stats: Vec<Stat>,
}

// Grouped lists can reuse a decision only with the same rounding margins.
#[derive(Clone, PartialEq, Eq, Hash)]
struct Stat {
    source: Source,
    dir: u8,
    gap_bits: u64,
}

#[derive(Clone, PartialEq, Eq, Hash)]
enum Source {
    Column(usize),
    // Store exact coefficient and error bits in the grouped cache key.
    Projection {
        terms: Vec<(usize, u64)>,
        slack_bits: u64,
    },
}

impl Stat {
    fn value(&self, row: &[f64]) -> f64 {
        let value = match &self.source {
            Source::Column(key) => row[*key],
            Source::Projection { terms, .. } => terms
                .iter()
                .fold(0., |s, &(key, bits)| s + row[key] * f64::from_bits(bits)),
        };
        if self.dir == UP { value } else { -value }
    }
}

fn magnitude(r: Range) -> f64 {
    r.lo.abs().max(r.hi.abs())
}

// As in Pando, cover both builds' rounding, including subnormal results
// and the arithmetic used to compute this margin.
fn margin(scale: f64, terms: usize) -> f64 {
    8. * terms as f64 * (f64::EPSILON * scale + f64::from_bits(1))
}

fn read_scale(slots: &SlotRanges, key: usize) -> f64 {
    slots.iter().map(|s| magnitude(s[key])).sum()
}

// These weights are for comparison only. Unlike scoring projection we
// require positive factors and track errors before any cancellation.
#[derive(Clone, Default)]
struct Linear {
    terms: Vec<(usize, f64)>,
    scale: f64,
    error: f64,
}

impl Linear {
    fn from_node(
        graph: &Graph,
        node: &Node,
        slots: &SlotRanges,
        inputs: &[Option<Self>],
    ) -> Option<Self> {
        let result = match node {
            Node::Read(key) => {
                let scale = read_scale(slots, *key);
                Self {
                    terms: vec![(*key, 1.)],
                    scale,
                    error: margin(scale, slots.len()),
                }
            }
            Node::Const(x) => Self {
                scale: x.abs(),
                ..Self::default()
            },
            Node::Prod(args) if args.len() == 2 => {
                let (factor, var) = match (&graph.nodes[args[0]], &graph.nodes[args[1]]) {
                    (Node::Const(k), _) => (*k, args[1]),
                    (_, Node::Const(k)) => (*k, args[0]),
                    _ => return None,
                };
                if factor <= 0. || !factor.is_finite() {
                    return None;
                }
                let mut out = inputs[var].clone()?;
                for (_, weight) in &mut out.terms {
                    *weight *= factor;
                    if !weight.is_normal() {
                        return None;
                    }
                }
                out.scale *= factor;
                out.error = out.error * factor + margin(out.scale, 2);
                out
            }
            Node::Sum(args) => {
                let mut out = Self::default();
                for &j in args {
                    let part = inputs[j].as_ref()?;
                    out.scale += part.scale;
                    out.error += part.error;
                    // Keep shared DAGs linear in the number of columns.
                    for &(key, weight) in &part.terms {
                        if let Some((_, total)) = out.terms.iter_mut().find(|(k, _)| *k == key) {
                            *total += weight;
                            if !total.is_finite() {
                                return None;
                            }
                        } else {
                            out.terms.push((key, weight));
                        }
                    }
                }
                out.error += margin(out.scale, args.len());
                out
            }
            _ => return None,
        };
        result.error.is_finite().then_some(result)
    }
}

fn linear_axes(graph: &Graph, slots: &SlotRanges) -> Vec<Option<Linear>> {
    // After scoring projection most sums only add a constant to one read.
    let can_combine = graph.nodes.iter().any(|node| {
        let Node::Sum(args) = node else { return false };
        args.iter()
            .filter(|&&i| !matches!(graph.nodes[i], Node::Const(_)))
            .nth(1)
            .is_some()
    });
    if !can_combine {
        return Vec::new();
    }
    let mut axes = Vec::with_capacity(graph.nodes.len());
    for node in &graph.nodes {
        axes.push(Linear::from_node(graph, node, slots, &axes));
    }
    for (node, axis) in graph.nodes.iter().zip(&mut axes) {
        if !matches!(node, Node::Sum(_)) || axis.as_ref().is_some_and(|a| a.terms.len() < 2) {
            *axis = None;
        }
    }
    axes
}

// Propagate sufficient gaps only through unconditional score paths.
// A shared input can use the least demanding of its paths to the score.
fn strict_gaps(
    graph: &Graph,
    ranges: &[Range],
    axes: &[Option<Linear>],
    score_gap: f64,
) -> Vec<f64> {
    let mut required = vec![f64::INFINITY; graph.nodes.len()];
    required[graph.roots[0]] = score_gap;
    let mut prefix = Vec::new();
    for (i, node) in graph.nodes.iter().enumerate().rev() {
        let mut gap = required[i];
        if !gap.is_finite() || axes.get(i).is_some_and(Option::is_some) {
            continue;
        }
        match node {
            Node::Sum(args) => {
                let scale = args.iter().map(|&j| magnitude(ranges[j])).sum();
                gap += margin(scale, args.len());
                for &j in args {
                    required[j] = required[j].min(gap);
                }
            }
            Node::Prod(args) if args.iter().all(|&j| ranges[j].lo >= 0.) => {
                prefix.clear();
                let (mut lo, mut hi) = (1., 1.);
                for &j in args {
                    let r = ranges[j];
                    hi *= r.hi;
                    prefix.push((lo, hi));
                    lo *= r.lo;
                }
                // For prefix * x, divide by the other factor's minimum.
                // A zero minimum or overflow leaves no finite proof.
                for (&j, &(before, after)) in args.iter().zip(&prefix).rev() {
                    gap += margin(after, 1);
                    if before > 0. {
                        required[j] = required[j].min(gap / before);
                    }
                    if ranges[j].lo == 0. {
                        break;
                    }
                    gap /= ranges[j].lo;
                }
            }
            _ => {}
        }
    }
    required
}

impl Graph {
    pub(crate) fn dominance(
        &self,
        ranges: &[Range],
        slots: &SlotRanges,
        score_gap: f64,
    ) -> Dominance {
        let mut axes = linear_axes(self, slots);
        let required = strict_gaps(self, ranges, &axes, score_gap);
        let mut columns = vec![0; slots[0].len()];
        let mut gaps = vec![f64::INFINITY; columns.len()];
        let mut stats = vec![];
        let mut directions = vec![0; self.nodes.len()];
        for &root in &self.roots {
            directions[root] = UP
        }
        for (i, node) in self.nodes.iter().enumerate().rev() {
            let mut dir = directions[i];
            if dir == 0 {
                continue;
            }
            if !ranges[i].lo.is_finite() || !ranges[i].hi.is_finite() {
                dir = BOTH
            }
            if let Some(axis) = axes.get_mut(i).and_then(Option::take) {
                if dir == BOTH {
                    for (key, _) in axis.terms {
                        columns[key] = BOTH;
                    }
                } else {
                    let slack = axis.error + margin(axis.scale, axis.terms.len());
                    let gap = if dir == UP {
                        required[i] + slack
                    } else {
                        f64::INFINITY
                    };
                    stats.push(Stat {
                        source: Source::Projection {
                            terms: axis
                                .terms
                                .into_iter()
                                .map(|(key, weight)| (key, weight.to_bits()))
                                .collect(),
                            slack_bits: slack.to_bits(),
                        },
                        dir,
                        gap_bits: gap.to_bits(),
                    });
                }
                continue;
            }
            match node {
                Node::Read(k) => {
                    columns[*k] |= dir;
                    if required[i].is_finite() {
                        let error = margin(read_scale(slots, *k), slots.len());
                        gaps[*k] = gaps[*k].min(required[i] + error);
                    }
                }
                Node::Sum(args) | Node::Min(args) | Node::Max(args) => {
                    for &arg in args {
                        directions[arg] |= dir
                    }
                }
                Node::Prod(args) => {
                    for (j, &arg) in args.iter().enumerate() {
                        let mut sign = dir;
                        for (k, &other) in args.iter().enumerate() {
                            if j == k || ranges[other].lo >= 0. {
                                continue;
                            }
                            sign = if ranges[other].hi <= 0. {
                                reverse(sign)
                            } else {
                                BOTH
                            };
                        }
                        directions[arg] |= sign;
                    }
                }
                Node::Threshold([x, y, a, b]) => {
                    directions[*a] |= dir;
                    directions[*b] |= dir;
                    let branch = if ranges[*a].lo >= ranges[*b].hi {
                        dir
                    } else if ranges[*a].hi <= ranges[*b].lo {
                        reverse(dir)
                    } else {
                        BOTH
                    };
                    directions[*x] |= branch;
                    directions[*y] |= reverse(branch);
                }
                Node::SumFrac([x, c]) => {
                    // x occurs twice. Rounding in x+c precludes assuming
                    // monotonicity in x, even with a positive constant.
                    directions[*x] |= BOTH;
                    directions[*c] |= if ranges[*x].lo >= 0. {
                        reverse(dir)
                    } else if ranges[*x].hi <= 0. {
                        dir
                    } else {
                        BOTH
                    };
                }
                _ => {
                    for &arg in node.inputs() {
                        directions[arg] |= BOTH
                    }
                }
            }
        }
        let mut exact = vec![];
        for (key, dir) in columns.into_iter().enumerate() {
            match dir {
                0 => {}
                BOTH => exact.push(key),
                _ => stats.push(Stat {
                    source: Source::Column(key),
                    dir,
                    gap_bits: if dir == UP { gaps[key] } else { f64::INFINITY }.to_bits(),
                }),
            }
        }
        Dominance { exact, stats }
    }
}

#[derive(Clone, Copy)]
struct Entry<'a> {
    id: usize,
    stats: &'a [f64],
}

impl Dominance {
    fn dominates(&self, a: Entry, b: Entry, rows: &[Vec<f64>]) -> bool {
        let mut wins = a.id < b.id;
        for ((&x, &y), stat) in a.stats.iter().zip(b.stats).zip(&self.stats) {
            if x < y {
                return false;
            }
            let diff = x - y;
            // Even an earlier rank must not trade inputs within the
            // projection error. Such a trade could miss a stat limit.
            if let Source::Projection { terms, slack_bits } = &stat.source
                && diff <= f64::from_bits(*slack_bits)
                && terms
                    .iter()
                    .any(|&(key, _)| rows[a.id][key].to_bits() != rows[b.id][key].to_bits())
            {
                return false;
            }
            wins |= diff > f64::from_bits(stat.gap_bits);
        }
        wins
    }

    /// On a distinct off-slot, preserve the set so every legal partner
    /// stays legal. All other bucket members are interchangeable.
    pub(crate) fn prune(
        &self,
        slot: &mut Vec<usize>,
        rows: &[Vec<f64>],
        top_n: usize,
        sets: Option<&[usize]>,
    ) -> bool {
        if slot.len() <= top_n {
            return false;
        }
        let width = self.stats.len();
        let mut values = Vec::with_capacity(width * slot.len());
        for &id in slot.iter() {
            values.extend(self.stats.iter().map(|stat| stat.value(&rows[id])));
        }
        if values.iter().any(|x| !x.is_finite()) {
            return false;
        }
        let mut entries: Vec<_> = slot
            .iter()
            .enumerate()
            .map(|(i, &id)| Entry {
                id,
                stats: &values[i * width..(i + 1) * width],
            })
            .collect();
        let signature = |id: usize| {
            sets.into_iter()
                .map(move |s| s[id] as u64)
                .chain(self.exact.iter().map(move |&key| rows[id][key].to_bits()))
        };
        // Equal signatures are contiguous. Every possible dominator sorts
        // before its victim, including earlier IDs with identical stats.
        entries.sort_unstable_by(|a, b| {
            signature(a.id)
                .cmp(signature(b.id))
                .then_with(|| b.stats.partial_cmp(a.stats).unwrap())
                .then(a.id.cmp(&b.id))
        });
        let original = slot.len();
        slot.clear();
        for group in entries.chunk_by_mut(|a, b| signature(a.id).eq(signature(b.id))) {
            let mut kept = 0;
            for i in 0..group.len() {
                let item = group[i];
                let mut needed = top_n;
                for (j, &other) in group[..kept].iter().enumerate() {
                    if kept - j < needed {
                        break;
                    }
                    if self.dominates(other, item, rows) {
                        needed -= 1;
                        if needed == 0 {
                            break;
                        }
                    }
                }
                if needed > 0 {
                    group[kept] = item;
                    kept += 1;
                    slot.push(item.id);
                }
            }
        }
        // Group-local IDs must have the same ordering as original ranks.
        slot.sort_unstable();
        slot.len() != original
    }
}

impl Search {
    pub(crate) fn prune_dominated(
        &self,
        work: &mut Work,
        values: &[Range],
        ranges: &SlotRanges,
        different: Option<&Different>,
    ) -> bool {
        if !values[self.graph.roots[0]].lo.is_finite()
            || work.slots.iter().all(|s| s.len() <= self.top_n)
        {
            return false;
        }
        let proof = self.graph.dominance(values, ranges, 0.);
        let mut changed = false;
        for (i, slot) in work.slots.iter_mut().enumerate() {
            let sets = different.and_then(|pair| {
                pair.slots
                    .iter()
                    .position(|&s| s == i)
                    .map(|side| pair.sets[side].as_slice())
            });
            changed |= proof.prune(slot, &self.candidates[i], self.top_n, sets);
        }
        changed
    }
}
