mod common;

use zzz_search::{Build, CoordinatorState, Graph, Node, Search, SetRules};

fn run(search: Search, rules: SetRules, total: u64) -> (Vec<Build>, u64) {
    let mut coordinator = CoordinatorState::prepare_grouped(search, rules, false).unwrap();
    common::finish(&mut coordinator, total, 7);
    (
        coordinator.builds().to_vec(),
        coordinator.progress().skipped,
    )
}

fn inventory(sets: &[Vec<usize>], top_n: usize) -> Search {
    let mut candidates = vec![vec![vec![0.; 4]]];
    for slot in sets {
        candidates.push(
            slot.iter()
                .enumerate()
                .map(|(i, &set)| {
                    let mut row = vec![0.; 4];
                    row[set] = 1.;
                    row[3] = 10. - i as f64;
                    row
                })
                .collect(),
        );
    }
    Search {
        candidates,
        graph: Graph {
            nodes: vec![
                Node::Read(0),
                Node::Const(4.),
                Node::Read(3),
                Node::Const(-1.),
                Node::Prod(vec![2, 3]),
                Node::Threshold([0, 1, 2, 4]),
            ],
            roots: vec![5],
        },
        minimum: vec![f64::NEG_INFINITY],
        top_n,
        set_keys: vec![0, 1, 2],
    }
}

#[test]
fn four_plus_two_search_matches_every_legal_assignment_including_ties() {
    let sets = vec![vec![0, 1, 2]; 6];
    let search = inventory(&sets, 500);
    let rules = SetRules {
        sets,
        fours: vec![],
        pairs: vec![1, 2],
        rainbow: false,
    };
    let mut expected = Vec::new();
    for mut n in 0..3_usize.pow(6) {
        let mut ids = vec![0; 7];
        let mut counts = [0; 3];
        for id in &mut ids[1..] {
            *id = n % 3;
            n /= 3;
            counts[*id] += 1;
        }
        if counts.contains(&4) && counts[1..].contains(&2) {
            let score = ids[1..].iter().map(|&id| 10. - id as f64).sum::<f64>();
            expected.push(Build {
                value: if counts[0] == 4 { score } else { -score },
                ids,
            });
        }
    }
    expected.sort_by(|a, b| b.value.total_cmp(&a.value).then(a.ids.cmp(&b.ids)));
    assert_eq!(run(search, rules, expected.len() as u64).0, expected);
}

#[test]
fn rainbow_assigns_all_fifths_sixths_and_distinct_singles_exactly_once() {
    for pairs in [vec![], vec![0], vec![1]] {
        let sets = vec![vec![0, 1, 2]; 6];
        let search = inventory(&sets, 500);
        let mut expected = Vec::new();
        for mut n in 0..3_usize.pow(6) {
            let mut ids = vec![0; 7];
            let mut counts = [0; 3];
            for id in &mut ids[1..] {
                *id = n % 3;
                n /= 3;
                counts[*id] += 1;
            }
            if counts[0] >= 4 && (pairs.is_empty() || pairs.iter().any(|&p| counts[p] >= 2)) {
                let value = ids[1..].iter().map(|&id| 10. - id as f64).sum::<f64>();
                expected.push(Build { value, ids });
            }
        }
        let rules = SetRules {
            sets,
            fours: vec![0, 0],
            pairs,
            rainbow: true,
        };
        expected.sort_by(|a, b| b.value.total_cmp(&a.value).then(a.ids.cmp(&b.ids)));
        assert_eq!(run(search, rules, expected.len() as u64).0, expected);
    }
}

#[test]
fn shared_basis_multiplies_each_candidate_before_a_partition_fixes_the_read() {
    // All builds read 1+5 or 1+4. Each allocation fixes both choices, but
    // 0.1*1 + 0.1*5 rounds to 0.6, one ULP below 0.1*(1+5).
    let sets = vec![vec![0], vec![0], vec![0], vec![0], vec![0, 1], vec![1]];
    let mut search = inventory(&sets, 2);
    for row in search.candidates.iter_mut().flatten() {
        row[3] = 0.;
    }
    search.candidates[1][0][3] = 1.;
    search.candidates[5][0][3] = 5.;
    search.candidates[5][1][3] = 4.;
    search.graph = Graph {
        nodes: vec![Node::Read(3), Node::Const(0.1), Node::Prod(vec![0, 1])],
        roots: vec![2],
    };
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![],
        rainbow: true,
    };
    let (builds, _) = run(search, rules, 2);
    assert_eq!(builds[0].value.to_bits(), 0.6_f64.to_bits());
    assert_eq!(builds[1].value.to_bits(), 0.5_f64.to_bits());
}

#[test]
fn preparation_filters_limits_and_reuses_a_bucket_under_opposite_set_bonuses() {
    // The same first slot belongs to two groups. Four of set 0 favors
    // earlier, stronger items. Four of set 1 reverses that preference.
    let sets = vec![
        vec![0, 0, 0],
        vec![0],
        vec![0, 1],
        vec![0, 1],
        vec![1],
        vec![1],
    ];
    let mut search = inventory(&sets, 1);
    search.candidates[1][0][3] = 40.;
    search.candidates[1][1][3] = 20.;
    search.candidates[1][2][3] = 1.;
    search.minimum.push(60.);
    search.graph.nodes.extend([
        Node::Const(200.),
        Node::Sum(vec![6, 4]),
        Node::Threshold([0, 1, 2, 7]),
    ]);
    search.graph.roots = vec![8, 2];
    let rules = SetRules {
        sets,
        fours: vec![],
        pairs: vec![],
        rainbow: false,
    };
    let mut coordinator = CoordinatorState::prepare_grouped(search, rules, false).unwrap();
    // Two infeasible choices, one dominated item in the first group.
    assert_eq!(coordinator.progress().total, 6);
    assert!(coordinator.progress().skipped >= 3);
    common::finish(&mut coordinator, 6, 1);
    assert_eq!(
        coordinator.builds(),
        [Build {
            value: 132.,
            ids: vec![0, 1, 0, 1, 1, 0, 0]
        }]
    );
}

#[test]
fn a_single_partner_can_forbid_every_stronger_replacement_even_after_splitting() {
    // All four-piece slots vary, forcing worker subdivision. Item zero in
    // the other slot has more of the only useful stat but makes a pair,
    // activating the penalty and leaving item one as the legal winner.
    for singleton in [4, 5] {
        let mut sets = vec![vec![0; 40]; 4];
        sets.extend([vec![1, 2], vec![1, 2]]);
        sets[singleton].pop();
        let mut search = inventory(&sets, 1);
        for slot in &mut search.candidates[1..5] {
            for (id, row) in slot.iter_mut().enumerate() {
                row[3] = id as f64;
            }
        }
        search.graph = Graph {
            nodes: vec![
                Node::Read(1),
                Node::Const(2.),
                Node::Const(-1.),
                Node::Read(3),
                Node::Threshold([0, 1, 2, 3]),
            ],
            roots: vec![4],
        };
        let rules = SetRules {
            sets,
            fours: vec![0],
            pairs: vec![],
            rainbow: true,
        };
        let (found, skipped) = run(search, rules, 2 * 40_u64.pow(4));
        let mut ids = vec![0, 39, 39, 39, 39, 1, 1];
        ids[singleton + 1] = 0;
        assert_eq!(found, [Build { value: 175., ids }]);
        assert!(skipped > 0);
    }
}

#[test]
fn a_dominated_disc_still_defines_the_original_group_arithmetic() {
    let sets = vec![vec![0, 0], vec![0], vec![0], vec![0], vec![1], vec![1]];
    let mut search = inventory(&sets, 1);
    for row in search.candidates.iter_mut().flatten() {
        row[3] = 0.;
    }
    search.candidates[1][0][3] = 5.;
    search.candidates[1][1][3] = 4.;
    search.candidates[2][0][3] = 1.;
    search.graph = Graph {
        nodes: vec![Node::Read(3), Node::Const(0.1), Node::Prod(vec![0, 1])],
        roots: vec![2],
    };
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![1],
        rainbow: false,
    };
    let (builds, skipped) = run(search, rules, 2);
    assert_eq!(skipped, 1);
    assert_eq!(builds[0].value.to_bits(), 0.6_f64.to_bits());
}

#[test]
fn distinct_pair_prefixes_exclude_equal_sets_after_a_live_cutoff() {
    // Either pair activates a penalty. Of the 100 off-slot choices,
    // only 6*7 + 4*3 distinct choices are worth scoring.
    let sets = vec![
        vec![1, 1, 1, 1, 1, 1, 2, 2, 2, 2],
        vec![0; 5],
        vec![0],
        vec![0],
        vec![0],
        vec![1, 2, 1, 2, 2, 2, 1, 2, 2, 2],
    ];
    let mut search = inventory(&sets, 500);
    search.graph = Graph {
        nodes: vec![
            Node::Read(1),
            Node::Read(2),
            Node::Max(vec![0, 1]),
            Node::Const(2.),
            Node::Const(-1.),
            Node::Read(3),
            Node::Threshold([2, 3, 4, 5]),
        ],
        roots: vec![6],
    };
    let mut expected = Vec::new();
    for a in 0..10 {
        for b in 0..10 {
            for mid in 0..5 {
                let value = 60. - (a + b + mid) as f64;
                if sets[0][a] != sets[5][b] && value >= 54. {
                    expected.push(Build {
                        value,
                        ids: vec![0, a, mid, 0, 0, 0, b],
                    });
                }
            }
        }
    }
    expected.sort_by(|a, b| b.value.total_cmp(&a.value).then(a.ids.cmp(&b.ids)));
    // Set identifiers need not be dense. Interleaving the forbidden
    // partners also forces partial batches in the inner slot.
    let sets = sets
        .into_iter()
        .map(|slot| slot.into_iter().map(|id| [0, 7, usize::MAX][id]).collect())
        .collect();
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![],
        rainbow: true,
    };
    let mut c = CoordinatorState::prepare_grouped(search, rules, false).unwrap();
    let mut w = common::worker(&c);
    while let Some(work) = c.next_assignment(0) {
        w.add_work(work);
        c.on_worker_progress(0, w.step_slice(1));
        w.raise_cutoff(54.);
        loop {
            let update = w.step_slice(3);
            let idle = update.idle;
            c.on_worker_progress(0, update);
            let p = c.progress();
            assert_eq!(p.computed + p.skipped + p.remaining, 500);
            if idle {
                break;
            }
        }
    }
    assert_eq!(c.builds(), expected);
    assert_eq!(c.progress().remaining, 0);
    assert!(c.progress().skipped > 230);
}

#[test]
fn an_impossible_pair_and_an_impossible_limit_both_finish_without_worker_work() {
    let sets = vec![vec![0, 1]; 6];
    for pair in [0, 1] {
        let mut search = inventory(&sets, 1);
        search.graph.roots.push(2);
        search.minimum.push(100.);
        let rules = SetRules {
            sets: sets.clone(),
            fours: vec![0],
            pairs: vec![pair],
            rainbow: false,
        };
        let total = if pair == 0 { 0 } else { 15 };
        let (builds, skipped) = run(search, rules, total);
        assert!(builds.is_empty());
        assert_eq!(skipped, total);
    }
}

#[test]
fn a_live_cutoff_retires_weaker_four_plus_two_groups_before_dispatch() {
    // The two middle slots must both finish the same set. Only the
    // stronger allocation should need a worker to complete the Search.
    let sets = vec![vec![0], vec![0], vec![0, 1], vec![0, 1], vec![1], vec![1]];
    let mut search = inventory(&sets, 1);
    search.graph = Graph {
        nodes: vec![
            Node::Read(3),
            Node::Const(1.),
            Node::Sum(vec![0, 1]),
            Node::Const(60.),
            Node::Const(0.),
            Node::Threshold([2, 3, 0, 4]),
            Node::Prod(vec![0, 5]),
        ],
        roots: vec![6],
    };
    let rules = SetRules {
        sets,
        fours: vec![],
        pairs: vec![],
        rainbow: false,
    };
    let mut c = CoordinatorState::prepare_grouped(search, rules, false).unwrap();
    c.set_workers(2);
    let mut worker = common::worker(&c);
    worker.add_work(c.next_assignment(0).unwrap());
    c.on_worker_progress(0, worker.step_slice(10));
    assert_eq!(
        c.builds(),
        [Build {
            value: 3600.,
            ids: vec![0; 7]
        }]
    );
    assert!(c.next_assignment(1).is_none());
    assert_eq!(c.progress().skipped, 1);
    assert_eq!(c.progress().remaining, 0);
}

#[test]
fn a_four_plus_two_cutoff_includes_the_last_bit_after_affine_cancellation() {
    let sets = vec![vec![0, 0], vec![0], vec![0], vec![0], vec![1], vec![1]];
    let mut search = inventory(&sets, 1);
    for row in search.candidates.iter_mut().flatten() {
        row[3] = 0.;
    }
    search.candidates[1][0][3] = 2.;
    search.candidates[2][0][3] = 7.;
    // 0.1 * (2 + 7) - 0.9 is zero, but distributing the multiplier
    // over the two slots raises the winning score by one ULP of 0.9.
    let cutoff = f64::EPSILON / 2.;
    search.minimum[0] = cutoff;
    search.graph = Graph {
        nodes: vec![
            Node::Read(3),
            Node::Const(0.1),
            Node::Prod(vec![0, 1]),
            Node::Const(-0.9),
            Node::Sum(vec![2, 3]),
        ],
        roots: vec![4],
    };
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![1],
        rainbow: false,
    };
    assert_eq!(
        run(search, rules, 2).0,
        [Build {
            value: cutoff,
            ids: vec![0; 7]
        }]
    );
}

#[test]
fn a_decisive_last_slot_skips_whole_prefixes_and_keeps_cutoff_ties() {
    // All 64 combinations of the first three slots tie. Only the last
    // disc in slot six meets the cutoff, and its original rank is four.
    let sets = vec![
        vec![0; 4],
        vec![0; 4],
        vec![0; 4],
        vec![0],
        vec![1],
        vec![2, 1, 1, 1, 1],
    ];
    let mut search = inventory(&sets, 64);
    for row in search.candidates.iter_mut().flatten() {
        row[3] = 0.;
    }
    for (id, row) in search.candidates[6].iter_mut().enumerate() {
        row[3] = (4 - id) as f64;
    }
    search.graph = Graph {
        nodes: vec![Node::Const(1.), Node::Read(3), Node::SumFrac([0, 1])],
        roots: vec![2],
    };
    search.minimum[0] = 1.;
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![1],
        rainbow: false,
    };
    let (builds, skipped) = run(search, rules, 256);
    let expected: Vec<_> = (0..64)
        .map(|n| Build {
            value: 1.,
            ids: vec![0, n / 16, n / 4 % 4, n % 4, 0, 0, 4],
        })
        .collect();
    assert_eq!(builds, expected);
    assert_eq!(skipped, 192);
}

#[test]
fn grouped_cutoff_keeps_original_ranks_for_ties_and_unordered_scores() {
    // The first item in slot six belongs to an ineligible set. Across
    // one batch the scores are 1, NaN, -1, 1, in local candidate order.
    let sets = vec![
        vec![0],
        vec![0],
        vec![0],
        vec![0],
        vec![1],
        vec![2, 1, 1, 1, 1],
    ];
    let mut search = inventory(&sets, 3);
    for row in search.candidates.iter_mut().flatten() {
        row[3] = 0.;
    }
    for (row, value) in search.candidates[6][1..].iter_mut().zip([1., 0., -1., 1.]) {
        row[3] = value;
    }
    search.minimum[0] = 1.;
    search.graph = Graph {
        nodes: vec![
            Node::Const(0.),
            Node::Read(3),
            Node::SumFrac([0, 1]),
            Node::Sum(vec![1, 2]),
        ],
        roots: vec![3],
    };
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![1],
        rainbow: false,
    };
    let (builds, _) = run(search, rules, 4);
    assert_eq!(
        builds.iter().map(|b| b.ids[6]).collect::<Vec<_>>(),
        [1, 2, 4]
    );
    assert_eq!(builds[0].value, 1.);
    assert!(builds[1].value.is_nan());
    assert_eq!(builds[2].value, 1.);
}

#[test]
fn flat_and_weighted_stats_trade_before_dispatch_without_breaking_rounded_ties() {
    for base in [0., 2f64.powi(55)] {
        let sets = vec![vec![0; 8], vec![0], vec![0], vec![0], vec![1], vec![1]];
        let mut search = inventory(&sets, 2);
        search.set_keys.clear();
        for row in search.candidates.iter_mut().flatten() {
            row.fill(0.);
        }
        let mut expected = Vec::new();
        for (i, row) in search.candidates[1].iter_mut().enumerate() {
            row[0] = 8. - i as f64;
            row[1] = i as f64;
            expected.push(Build {
                value: base + (row[0] + 2. * row[1]),
                ids: vec![0, i, 0, 0, 0, 0, 0],
            });
        }
        expected.sort_by(|a, b| b.value.total_cmp(&a.value));
        search.graph = Graph {
            nodes: vec![
                Node::Read(0),
                Node::Read(1),
                Node::Const(2.),
                Node::Prod(vec![1, 2]),
                Node::Const(base),
                Node::Sum(vec![0, 3, 4]),
            ],
            roots: vec![5],
        };
        let rules = SetRules {
            sets,
            fours: vec![0],
            pairs: vec![1],
            rainbow: false,
        };
        let mut coordinator = CoordinatorState::prepare_grouped(search, rules, false).unwrap();
        if base == 0. {
            assert_eq!(coordinator.progress().skipped, 6);
        }
        common::finish(&mut coordinator, 8, 1);
        assert_eq!(coordinator.builds(), &expected[..2]);
    }
}

#[test]
fn rainbow_prunes_within_each_set_and_keeps_the_best_legal_partners() {
    // A fifth match can use either set. A distinct pair cannot use the
    // stronger set 1 discs with the high-scoring set 1 partner.
    let sets = vec![
        vec![0],
        vec![0],
        vec![0],
        vec![0],
        vec![0, 1, 2],
        vec![1, 2, 1, 2, 1, 2, 1, 2],
    ];
    let mut search = inventory(&sets, 2);
    search.graph = Graph {
        nodes: vec![
            Node::Read(1),
            Node::Read(2),
            Node::Max(vec![0, 1]),
            Node::Const(2.),
            Node::Const(-1.),
            Node::Read(3),
            Node::Threshold([2, 3, 4, 5]),
        ],
        roots: vec![6],
    };
    let left = [0., 100., 1.];
    let right = [12., 1., 13., 3., 14., 3., 15., 4.];
    for (row, value) in search.candidates[5].iter_mut().zip(left) {
        row[3] = value;
    }
    for (row, value) in search.candidates[6].iter_mut().zip(right) {
        row[3] = value;
    }
    let mut expected = Vec::new();
    for (i, a) in left.into_iter().enumerate() {
        for (j, b) in right.into_iter().enumerate() {
            expected.push(Build {
                value: if sets[4][i] == sets[5][j] {
                    -1.
                } else {
                    40. + a + b
                },
                ids: vec![0, 0, 0, 0, 0, i, j],
            });
        }
    }
    expected.sort_by(|a, b| b.value.total_cmp(&a.value));
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![],
        rainbow: true,
    };
    let mut coordinator = CoordinatorState::prepare_grouped(search, rules, false).unwrap();
    // At most two per ordinary group and two per distinct partner.
    assert!(coordinator.progress().remaining <= 10);
    common::finish(&mut coordinator, 24, 1);
    assert_eq!(coordinator.builds(), &expected[..2]);
}

#[test]
fn a_gain_lost_when_the_worker_combines_multipliers_keeps_the_earlier_rank() {
    let sets = vec![vec![0, 0], vec![0], vec![0], vec![0], vec![1], vec![1]];
    let mut search = inventory(&sets, 1);
    search.candidates[1][0][3] = 1e200;
    search.candidates[1][1][3] = 2e200;
    // In the worker's scoring basis the coefficient is 1e-200 * 1e-200.
    // The coordinator sees two different nonzero scores before projection.
    search.graph = Graph {
        nodes: vec![
            Node::Read(3),
            Node::Const(1e-200),
            Node::Prod(vec![0, 1, 1]),
        ],
        roots: vec![2],
    };
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![1],
        rainbow: false,
    };
    let (builds, _) = run(search, rules, 2);
    assert_eq!(
        builds,
        [Build {
            value: 0.,
            ids: vec![0; 7]
        }]
    );
}

#[test]
fn successive_groups_keep_their_own_branch_constants_and_table_values() {
    // The pair chooses either a numeric score or a lookup on a varying
    // disc stat. Both groups run on the same worker, across slice boundaries.
    use zzz_search::Literal::Text;
    let sets = vec![
        vec![0; 5],
        vec![0],
        vec![0],
        vec![0],
        vec![1, 2],
        vec![1, 2],
    ];
    let mut search = inventory(&sets, 10);
    for (id, row) in search.candidates[1].iter_mut().enumerate() {
        row[3] = id as f64;
    }
    for slot in &mut search.candidates[2..] {
        for row in slot {
            row[3] = 0.;
        }
    }
    search.graph = Graph {
        nodes: vec![
            Node::Read(1),
            Node::Const(2.),
            Node::Read(3),
            Node::Subscript([2], vec![Text(1), Text(2)]),
            Node::Const(10.),
            Node::Const(20.),
            Node::Const(30.),
            Node::Lookup(vec![3, 4, 5, 6], vec![1, 2]),
            Node::Threshold([0, 1, 7, 2]),
        ],
        roots: vec![8],
    };
    let rules = SetRules {
        sets,
        fours: vec![0],
        pairs: vec![],
        rainbow: false,
    };
    let (builds, _) = run(search, rules, 10);
    let results: Vec<_> = builds
        .iter()
        .map(|b| (b.ids[1], b.ids[5], b.value))
        .collect();
    assert_eq!(
        results,
        [
            (1, 0, 30.),
            (0, 0, 20.),
            (2, 0, 10.),
            (3, 0, 10.),
            (4, 0, 10.),
            (4, 1, 4.),
            (3, 1, 3.),
            (2, 1, 2.),
            (1, 1, 1.),
            (0, 1, 0.),
        ]
    );
}
