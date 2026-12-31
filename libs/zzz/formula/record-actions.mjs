// Learn how each action plays out from recorded fights: when its hits land,
// what they are part of, and when the next input works. Read
// libs/zzz/docs/agent-actions.md before changing it.
// Usage, from the repo root after bundling:
//   node record-actions.mjs <logs> [<out> [<run id>]]
// <logs> holds one <run id>.json per fight. Without <out> it only reports how
// well the actions predict fights that they were not learned from. The last
// argument leaves a fight out, to test the actions on it.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { median } from './combat-log.mjs'
import { learn, readFights, SLACK, testActions } from './learn-actions.mjs'

const [logs, out, without] = process.argv.slice(2)
assert(logs, 'Pass the directory with the logs')
/** Fights are tested in this many groups, with actions from the others */
const GROUPS = 10
const site = 'https://assets.analytics.moe/runs/'

const fightsOf = readFights(logs, without)

const pct = (x) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : '')
const report = {}
const errors = []
const allOffsets = []
if (out) mkdirSync(out, { recursive: true })
for (const key of Object.keys(fightsOf).sort()) {
  const fights = fightsOf[key]
  const count = Math.min(fights.length, GROUPS)
  const tests =
    fights.length < 2 || without
      ? []
      : Array.from({ length: count }, (_, group) => {
          const isTested = (_fight, i) => i % count === group
          const learned = learn(
            key,
            fights.filter((f, i) => !isTested(f, i))
          )
          return fights
            .filter(isTested)
            .map((fight) => testActions(key, learned, fight))
        }).flat()
  const offsets = tests.flatMap((t) => t.offsets)
  const off = tests.map((t) => t.predicted / t.recorded - 1)
  errors.push(...off)
  allOffsets.push(...offsets)
  const { actions, background, visits } = learn(key, fights)
  const list = Object.values(actions)
  report[key] = {
    fights: fights.length,
    actions: list.length,
    steady: list.filter((a) => a.steady >= 0.8).length,
    'varying cost': list.filter((a) => a.unknownCosts).length,
    background: background.length,
    visits: visits.length,
    'median error': off.length ? pct(median(off.map(Math.abs))) : '',
    lowest: off.length ? pct(Math.min(...off)) : '',
    highest: off.length ? pct(Math.max(...off)) : '',
    '2 frames': pct(offsets.filter((o) => o <= SLACK).length / offsets.length),
  }
  if (!out) continue
  // Name each fight once.
  const runs = fights.map((f) => f.run)
  for (const action of list)
    action.runs = action.runs.map((run) => runs.indexOf(run))
  writeFileSync(
    join(out, `${key}_gen.json`),
    `${JSON.stringify({ runs: runs.map((run) => `${site}${run}`), actions, background, visits })}\n`
  )
}
if (out)
  writeFileSync(
    join(out, 'recordedAgents_gen.json'),
    `${JSON.stringify(Object.keys(report))}\n`
  )
if (without) process.exit()
console.table(report)
const within = (list, limit) =>
  pct(list.filter((x) => Math.abs(x) <= limit).length / list.length)
console.log({
  agents: Object.keys(report).length,
  tests: errors.length,
  medianError: pct(median(errors.map(Math.abs))),
  within10: within(errors, 0.1),
  within20: within(errors, 0.2),
  within2Frames: within(allOffsets, SLACK),
  within100ms: within(allOffsets, 100),
})
