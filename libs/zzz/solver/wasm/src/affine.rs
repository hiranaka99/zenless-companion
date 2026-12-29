//! As in Pando's reaffine, multiply each candidate before summing the
//! slots. Applying the same factor to a completed build can round differently.
use crate::{
    Graph, Node, Search,
    bounds::{Range, SlotRanges},
};

#[derive(Clone, Default)]
struct Weight {
    offset: f64,
    // Preserve insertion order: column identity does not determine sum order.
    terms: Vec<(usize, f64)>,
}

impl Weight {
    fn from_node(node: &Node, weights: &[Option<Self>]) -> Option<Self> {
        match node {
            Node::Read(key) => Some(Self {
                offset: 0.,
                terms: vec![(*key, 1.)],
            }),
            Node::Const(x) => Some(Self {
                offset: *x,
                terms: vec![],
            }),
            Node::Sum(args) => {
                let mut sum = Self::default();
                for &i in args {
                    let term = weights[i].as_ref()?;
                    sum.offset += term.offset;
                    for &(key, scale) in &term.terms {
                        if let Some((_, value)) = sum.terms.iter_mut().find(|(k, _)| *k == key) {
                            *value += scale;
                        } else {
                            sum.terms.push((key, scale));
                        }
                    }
                }
                Some(sum)
            }
            Node::Prod(args) => {
                let mut variable = None;
                let mut factor = 1.;
                for &i in args {
                    let term = weights[i].as_ref()?;
                    if term.terms.is_empty() {
                        factor *= term.offset;
                    } else if variable.replace(term).is_some() {
                        return None;
                    }
                }
                // Distributing infinity across a zero offset (or an empty
                // slot) introduces NaN even for a nonzero completed read.
                if !factor.is_finite() {
                    return None;
                }
                let mut result = variable?.clone();
                result.offset *= factor;
                for (_, value) in &mut result.terms {
                    *value *= factor;
                }
                Some(result)
            }
            _ => None,
        }
    }
}

pub(crate) fn project(search: &mut Search) -> bool {
    let graph = &mut search.graph;
    let mut weights = Vec::with_capacity(graph.nodes.len());
    for node in &graph.nodes {
        weights.push(Weight::from_node(node, &weights));
    }
    // Only the maximal linear expressions need projected columns.
    let mut needed = vec![false; graph.nodes.len()];
    for &root in &graph.roots {
        needed[root] = true;
    }
    for i in (0..graph.nodes.len()).rev() {
        if needed[i] && weights[i].is_none() {
            for &arg in graph.nodes[i].inputs() {
                needed[arg] = true;
            }
        }
    }
    let changed = graph.nodes.iter().enumerate().any(|(i, node)| {
        if !needed[i] || weights[i].as_ref().is_none_or(|w| w.terms.is_empty()) {
            return false;
        }
        match node {
            Node::Read(_) => false,
            Node::Sum(args) if args.len() == 2 => !matches!(
                (&graph.nodes[args[0]], &graph.nodes[args[1]]),
                (Node::Read(_), Node::Const(_)) | (Node::Const(_), Node::Read(_))
            ),
            _ => true,
        }
    });
    // Even swapping Read + Const changes rounding after flattening.
    if !changed {
        return false;
    }
    let mut columns = std::collections::HashMap::new();
    let mut ids = vec![0; graph.nodes.len()];
    for (i, mut node) in std::mem::take(&mut graph.nodes).into_iter().enumerate() {
        if !needed[i] {
            continue;
        }
        if let Some(weight) = &weights[i] {
            node = if weight.terms.is_empty() {
                Node::Const(weight.offset)
            } else {
                let column = match weight.terms.as_slice() {
                    [(key, 1.)] => *key,
                    terms => {
                        // Only the identity is sorted. The first occurrence
                        // determines addition order for every matching column.
                        let mut key: Vec<_> =
                            terms.iter().map(|&(k, x)| (k, x.to_bits())).collect();
                        key.sort_unstable();
                        *columns.entry(key).or_insert_with(|| {
                            let column = search.candidates[0][0].len();
                            for c in search.candidates.iter_mut().flatten() {
                                c.push(
                                    terms
                                        .iter()
                                        .fold(0., |sum, &(key, scale)| sum + c[key] * scale),
                                );
                            }
                            column
                        })
                    }
                };
                if weight.offset == 0. {
                    Node::Read(column)
                } else {
                    let start = graph.nodes.len();
                    graph
                        .nodes
                        .extend([Node::Const(weight.offset), Node::Read(column)]);
                    Node::Sum(vec![start, start + 1])
                }
            };
        } else {
            node.remap_inputs(&ids);
        }
        ids[i] = graph.nodes.len();
        graph.nodes.push(node);
    }
    graph.remap_roots(&ids);
    compact_columns(search);
    true
}

/// Keep the relative order of surviving columns. Copy down in place only
/// after all projections have read the original candidate rows.
fn compact_columns(search: &mut Search) {
    let width = search.candidates[0][0].len();
    let mut remap = vec![None; width];
    for node in &search.graph.nodes {
        if let Node::Read(key) = node {
            remap[*key] = Some(0);
        }
    }
    let mut live = Vec::new();
    for (old, key) in remap.iter_mut().enumerate() {
        if key.is_some() {
            *key = Some(live.len());
            live.push(old);
        }
    }
    if live.len() == width {
        return;
    }
    for node in &mut search.graph.nodes {
        if let Node::Read(key) = node {
            *key = remap[*key].unwrap();
        }
    }
    search.set_keys.retain_mut(|key| {
        if let Some(&Some(new)) = remap.get(*key) {
            *key = new;
            true
        } else {
            false
        }
    });
    for row in search.candidates.iter_mut().flatten() {
        for (new, &old) in live.iter().enumerate() {
            row[new] = row[old];
        }
        row.truncate(live.len());
    }
}

/// Bound the change in score when a worker distributes multipliers over
/// slots, merges columns and regroups constants. Like Game-opt's productBound,
/// charge rounding against absolute contributions *before* cancellation.
/// 1e-9 allows over four million binary64 epsilons for at most 512 expanded
/// nodes and seven slots, including the arithmetic computing the scale.
pub(crate) fn projection_slack(graph: &Graph, slots: &SlotRanges, values: &[Range]) -> f64 {
    let mut scales = Vec::<f64>::with_capacity(graph.nodes.len());
    let mut sizes = Vec::<usize>::with_capacity(graph.nodes.len());
    let mut growth = Vec::<f64>::with_capacity(graph.nodes.len());
    for (i, node) in graph.nodes.iter().enumerate() {
        let size = node
            .inputs()
            .iter()
            .fold(1usize, |n, &j| n.saturating_add(sizes[j]));
        sizes.push(size);
        let scale = match node {
            Node::Read(key) => slots
                .iter()
                .map(|s| s[*key].lo.abs().max(s[*key].hi.abs()))
                .sum(),
            Node::Const(x) => x.abs(),
            Node::Sum(args) => args.iter().map(|&j| scales[j]).sum(),
            Node::Prod(args) => args.iter().map(|&j| scales[j]).product(),
            Node::Min(args) | Node::Max(args) => args.iter().map(|&j| scales[j]).fold(0., f64::max),
            Node::SumFrac([x, y]) if values[*x].lo >= 0. && values[*y].lo >= 0. => {
                let low = values[*x].lo + values[*y].lo;
                let inputs = scales[*x] + scales[*y];
                // For f=x/(x+y), df=((1-f)dx-f dy)/(x+y+dx+dy).
                // Require the perturbed denominator to stay above low/2.
                if low >= 1e-10 && inputs <= 1e4 * low {
                    1. + 2. * inputs / low
                } else {
                    f64::INFINITY
                }
            }
            // A worker folds every proven branch over the original group
            // before projecting. For unresolved tests the interval already
            // covers both arms, even if a rounded comparison changes sides.
            Node::Threshold([_, _, a, b]) | Node::Match([_, _, a, b]) => scales[*a].max(scales[*b]),
            _ => f64::INFINITY,
        };
        // Even when the result is small, a reordered subproduct must
        // neither overflow nor magnify subnormal errors into the allowance.
        let magnitude = match node {
            Node::Prod(args) => args.iter().map(|&j| growth[j]).product(),
            Node::Sum(args) => args.iter().map(|&j| growth[j]).sum(),
            _ => node
                .inputs()
                .iter()
                .map(|&j| growth[j])
                .fold(scale.max(1.), f64::max),
        };
        growth.push(magnitude);
        scales.push(
            if size <= 512
                && magnitude <= 1e200
                && scale <= 1e20
                && values[i].hi.is_finite()
                && values[i].lo.is_finite()
            {
                scale.max(1e-10)
            } else {
                f64::INFINITY
            },
        );
    }
    scales[graph.roots[0]] * 1e-9
}
