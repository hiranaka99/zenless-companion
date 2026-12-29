//! Compile once per scoring basis. Registers keep graph indices so roots
//! and typed table data can be shared with the graph used for bounds.
mod quad;
use crate::{Graph, Literal, Node, Search};
pub(crate) use quad::Quad;

enum Op {
    Read(usize),
    Sum,
    Prod,
    Min,
    Max,
    SumFrac,
    Threshold,
    Match,
    Typed,
}

struct Instruction {
    op: Op,
    dst: usize,
    start: usize,
    end: usize,
}

#[derive(Default)]
pub(crate) struct Scorer {
    tape: Vec<Instruction>,
    operands: Vec<usize>,
    values: Vec<Quad>,
    literals: Vec<[Literal; 4]>,
}

impl Scorer {
    pub fn invalidate(&mut self) {
        self.values.clear();
    }

    fn compile(&mut self, graph: &Graph) {
        self.tape.clear();
        self.operands.clear();
        self.values.resize(graph.nodes.len(), Quad::splat(0.));
        let typed = graph.nodes.iter().any(|n| {
            matches!(
                n,
                Node::Subscript(..) | Node::Text(_) | Node::Lookup(..) | Node::Undefined
            )
        });
        self.literals.resize(
            if typed { graph.nodes.len() } else { 0 },
            [Literal::Undefined; 4],
        );
        for (dst, node) in graph.nodes.iter().enumerate() {
            let op = match node {
                Node::Const(_) | Node::Text(_) | Node::Undefined => {
                    let literal = match node {
                        Node::Const(x) => Literal::Number(*x),
                        Node::Text(id) => Literal::Text(*id),
                        _ => Literal::Undefined,
                    };
                    self.values[dst] = Quad::splat(literal.number());
                    if typed {
                        self.literals[dst] = [literal; 4];
                    }
                    continue;
                }
                Node::Read(key) => Op::Read(*key),
                Node::Sum(_) => Op::Sum,
                Node::Prod(_) => Op::Prod,
                Node::Min(_) => Op::Min,
                Node::Max(_) => Op::Max,
                Node::SumFrac(_) => Op::SumFrac,
                Node::Threshold(_) if !typed => Op::Threshold,
                Node::Match(_) if !typed => Op::Match,
                _ => Op::Typed,
            };
            let start = self.operands.len();
            self.operands.extend_from_slice(node.inputs());
            self.tape.push(Instruction {
                op,
                dst,
                start,
                end: self.operands.len(),
            });
        }
    }

    pub fn evaluate(
        &mut self,
        search: &Search,
        cursor: &crate::cursor::Cursor,
        first: usize,
    ) -> [Option<f64>; 4] {
        // Whole groups can be rejected without a single score.
        if self.values.is_empty() {
            self.compile(&search.graph);
        }
        let v = &mut self.values;
        let typed = &mut self.literals;
        let graph = &search.graph;
        for inst in &self.tape {
            let i = inst.dst;
            let args = &self.operands[inst.start..inst.end];
            let terms = || args.iter().map(|&j| v[j]);
            let value = match inst.op {
                Op::Read(k) => cursor.read(k, first),
                Op::Sum => terms().reduce(Quad::add).unwrap_or(Quad::splat(0.)),
                Op::Prod => terms().reduce(Quad::mul).unwrap_or(Quad::splat(1.)),
                Op::Min => terms()
                    .reduce(Quad::min)
                    .unwrap_or(Quad::splat(f64::INFINITY)),
                Op::Max => terms()
                    .reduce(Quad::max)
                    .unwrap_or(Quad::splat(f64::NEG_INFINITY)),
                Op::SumFrac => {
                    let x = v[args[0]];
                    x.div(x.add(v[args[1]]))
                }
                Op::Threshold => v[args[0]].threshold(v[args[1]], v[args[2]], v[args[3]]),
                Op::Match => v[args[0]].matches(v[args[1]], v[args[2]], v[args[3]]),
                Op::Typed => {
                    // JS strict equality distinguishes numbers, text and
                    // undefined. Preserve the selected type until coercion.
                    let result = std::array::from_fn(|l| match &graph.nodes[i] {
                        Node::Threshold(_) => {
                            typed[if v[args[0]].lanes()[l] >= v[args[1]].lanes()[l] {
                                args[2]
                            } else {
                                args[3]
                            }][l]
                        }
                        Node::Match(_) => {
                            typed[if typed[args[0]][l] == typed[args[1]][l] {
                                args[2]
                            } else {
                                args[3]
                            }][l]
                        }
                        Node::Subscript(_, table) => {
                            Literal::subscript(table, v[args[0]].lanes()[l])
                        }
                        Node::Lookup(_, keys) => typed[args[typed[args[0]][l].arm(keys)]][l],
                        _ => unreachable!(),
                    });
                    typed[i] = result;
                    v[i] = Quad::load(result.map(Literal::number));
                    continue;
                }
            };
            v[i] = value;
            if !typed.is_empty() {
                typed[i] = value.lanes().map(Literal::Number)
            }
        }
        let mut results = v[graph.roots[0]].lanes().map(Some);
        for (&root, &minimum) in graph.roots.iter().zip(&search.minimum).skip(1) {
            for (out, value) in results.iter_mut().zip(v[root].lanes()) {
                if minimum > value {
                    *out = None
                }
            }
        }
        results
    }
}
