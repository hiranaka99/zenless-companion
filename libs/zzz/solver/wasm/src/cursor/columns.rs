use crate::{
    Search, Work,
    bounds::{Range, SlotRanges},
    score::Quad,
};

struct Term {
    depth: usize,
    offset: usize,
    range: Range,
}

#[derive(Clone, Copy)]
struct Read {
    start: usize,
    end: usize,
    suffix: Option<Range>,
}

/// One packed column per nonzero (slot, stat), in the order the cursor
/// visits the candidates. A steal only truncates lists, so offsets stay valid.
#[derive(Default)]
pub(crate) struct Columns {
    depths: Vec<usize>,
    data: Vec<f64>,
    terms: Vec<Term>,
    sums: Vec<f64>,
    advance: Vec<Vec<usize>>,
    reads: Vec<Read>,
    width: usize,
}

impl Columns {
    pub fn pack(&mut self, search: &Search, work: &Work, ranges: &SlotRanges, order: &[usize]) {
        let width = ranges[0].len();
        self.width = width;
        let depths = &mut self.depths;
        depths.resize(order.len(), 0);
        for (depth, &slot) in order.iter().enumerate() {
            depths[slot] = depth;
        }
        let data = &mut self.data;
        let terms = &mut self.terms;
        let advance = &mut self.advance;
        let reads = &mut self.reads;
        data.clear();
        terms.clear();
        advance.resize_with(order.len(), Vec::new);
        for steps in advance.iter_mut() {
            steps.clear();
        }
        reads.resize(
            width * order.len(),
            Read {
                start: 0,
                end: 0,
                suffix: None,
            },
        );
        for key in 0..width {
            let mut start = terms.len();
            let mut ready = 0;
            // Small integer columns (including set counts) have exact
            // partial sums in any grouping. Never regroup arbitrary floats.
            let mut exact = order.len() <= 8;
            for (slot, ids) in work.slots.iter().enumerate() {
                let range = ranges[slot][key];
                // Reads start at +0, so even adding -0 cannot give -0.
                if range.lo == 0. && range.hi == 0. {
                    continue;
                }
                let depth = depths[slot];
                ready = ready.max(depth);
                // Only extend the contiguous prefix in original slot order.
                // A slot visited early waits for every preceding contribution.
                if ready + 1 < order.len() {
                    advance[ready].push(terms.len());
                }
                terms.push(Term {
                    depth,
                    offset: data.len(),
                    range,
                });
                for &id in ids {
                    let x = search.candidates[slot][id][key];
                    exact = exact && x.abs() <= (1u64 << 50) as f64 && x.fract() == 0.;
                    data.push(x);
                }
                if depth + 1 == order.len() {
                    // A final short batch can still load four adjacent lanes.
                    data.extend([0.; 3]);
                }
            }
            let end = terms.len();
            for depth in 0..order.len() {
                while start < end && terms[start].depth < depth {
                    start += 1;
                }
                let tail = &terms[start..end];
                let suffix = match tail {
                    [term] => Some(term.range),
                    _ if exact && tail.iter().all(|t| t.depth >= depth) => {
                        tail.iter().map(|t| t.range).reduce(Range::add)
                    }
                    _ => None,
                };
                reads[depth * width + key] = Read { start, end, suffix };
            }
            // sums[end] holds the completed column. Leave a separate zero
            // at the beginning of the next one.
            terms.push(Term {
                depth: 0,
                offset: 0,
                range: Range::point(0.),
            });
        }
        self.sums.clear();
        self.sums.resize(terms.len(), 0.);
    }

    pub fn descend(&mut self, depth: usize, positions: &[usize]) {
        for &i in &self.advance[depth] {
            let t = &self.terms[i];
            self.sums[i + 1] = self.sums[i] + self.data[t.offset + positions[t.depth] - 1];
        }
    }

    pub fn bound(&self, key: usize, depth: usize, positions: &[usize]) -> Range {
        let read = self.reads[depth * self.width + key];
        let mut sum = Range::point(self.sums[read.start]);
        if let Some(suffix) = read.suffix {
            return sum.add(suffix);
        }
        // Interleaved choices or rounding-sensitive suffixes retain every
        // original addition, including the handling of opposite infinities.
        for term in &self.terms[read.start..read.end] {
            sum = sum.add(if term.depth < depth {
                Range::point(self.data[term.offset + positions[term.depth] - 1])
            } else {
                term.range
            });
        }
        sum
    }

    pub fn score(&self, key: usize, positions: &[usize], first: usize) -> Quad {
        let depth = positions.len() - 1;
        let read = self.reads[depth * self.width + key];
        let mut sum = Quad::splat(self.sums[read.start]);
        if read.start < read.end {
            let offset = self.terms[read.start].offset + first;
            sum = sum.add(Quad::load(
                self.data[offset..offset + 4].try_into().unwrap(),
            ));
            // The innermost loop need not be the last contributing slot.
            for term in &self.terms[read.start + 1..read.end] {
                sum = sum.add(Quad::splat(
                    self.data[term.offset + positions[term.depth] - 1],
                ));
            }
        }
        sum
    }
}
