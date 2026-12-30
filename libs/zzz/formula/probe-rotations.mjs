// Read-only input and calculator study. Run from the repo root as described in
// libs/zzz/docs/team-damage-feasibility.md. No account or network access.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { listedTargets } from './src/data/char/listedTargetValue'
import { squadCalculator } from './src/data/char/testSquad'
import { conditionalEntries } from './src/data/util'

const dump = process.argv[2]
assert(dump, 'Pass the updated ZenlessData directory')
const source = 'libs/zzz/dm/HakushinData'
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const version = (path) =>
  execFileSync('git', ['-C', path, 'log', '-1', '--format=%H %s'], {
    encoding: 'utf8',
  }).trim()
console.log(version(source), version(dump))
const ids = json('libs/zzz/dm/src/dm/character/characterIdMap.json')
assert.deepEqual(Object.values(ids).sort(), [...allCharacterKeys].sort())

// Exclude Main/Growth, which differ between damage and Daze display rows.
// Do not interpret raw fields as per-action costs or as seconds.
const fields = [
  'DamagePercentage',
  'DamagePercentageGrowth',
  'StunRatio',
  'StunRatioGrowth',
  'AttributeInfliction',
  'SpRecovery',
  'FeverRecovery',
  'RpRecovery',
  'SpConsume',
  'AttackData',
]
const skills = new Map()
const costAgents = new Set()
const costLabels = new Set()
let costRows = 0
for (const [id, agent] of Object.entries(ids)) {
  const raw = json(join(source, 'character', `${id}.json`))
  assert.equal(String(raw.Id), id)
  for (const section of Object.values(raw.Skill))
    for (const move of section.Description)
      for (const row of move.Param ?? []) {
        if (/\bcost\b/i.test(row.Name)) {
          costRows++
          costAgents.add(agent)
          costLabels.add(row.Name)
        }
        for (const [key, values] of Object.entries(row.Param ?? {})) {
          const record = { agent }
          for (const field of fields) {
            assert(Object.hasOwn(values, field), `${key} missing ${field}`)
            record[field] = values[field]
          }
          if (skills.has(key)) assert.deepEqual(skills.get(key), record)
          skills.set(key, record)
        }
      }
}
console.log({
  agents: allCharacterKeys.length,
  skillIds: skills.size,
  costRows,
  costLabels: costLabels.size,
  costAgents: costAgents.size,
})

// Match obfuscated names from this revision by ID and whole-column equality.
const [table] = Object.values(
  json(join(dump, 'FileCfg/AvatarSkillTemplateTb.json'))
)
const columns = Object.keys(table[0])
const idColumns = columns.filter((col) => {
  const matches = table.filter((r) => skills.has(String(r[col])))
  return (
    matches.length === skills.size &&
    new Set(matches.map((r) => r[col])).size === skills.size
  )
})
assert.equal(idColumns.length, 1)
const joined = table.flatMap((row) => {
  const record = skills.get(String(row[idColumns[0]]))
  return record ? [{ row, record }] : []
})
const coverage = {}
for (const field of fields) {
  const populated = joined.filter(({ record }) =>
    Array.isArray(record[field]) ? record[field].length : record[field] !== 0
  )
  const matching = columns.filter((col) =>
    joined.every(
      ({ row, record }) =>
        JSON.stringify(row[col]) === JSON.stringify(record[field])
    )
  )
  coverage[field] = {
    nonemptyIds: populated.length,
    agents: new Set(populated.map((x) => x.record.agent)).size,
    matchingColumns: matching.length,
  }
  assert.equal(matching.length, 1, field)
}
console.table(coverage)

const folder = join(source, 'monster')
const files = readdirSync(folder).filter((f) => f.endsWith('.json'))
const monsters = files.map((f) => json(join(folder, f)))
const variants = monsters.flatMap((m) =>
  Object.values(m.MonsterInfo).map((v) => ({
    v,
    thresholds: m.ElementAbnormal,
  }))
)
const elements = ['Physical', 'Fire', 'Ice', 'Electric', 'Ether', 'Wind']
console.log({
  monsterFiles: files.length,
  variants: variants.length,
  stunAndCurve: variants.filter(
    ({ v }) => v.Stats?.Stun > 0 && v.Curves?.Stun?.Curve?.length
  ).length,
  sixBuildupLookups: variants.filter(({ v, thresholds }) =>
    elements.every((e) => thresholds?.[v.Stats?.[`${e}BuildupCurve`]] > 0)
  ).length,
})

// Three consecutive roster entries, wrapping around. Every Agent occupies
// each slot once. Synthetic switch between two snapshots, no action timing.
const squads = allCharacterKeys.map((_, i) =>
  [0, 1, 2].map((j) => ({
    key: allCharacterKeys[(i + j) % allCharacterKeys.length],
  }))
)
const dimensions = new Set(['standardDmg', 'sharpDmg', 'sheerDmg'])
function sample(members, firstOnly = false) {
  const make = (stunned) =>
    squadCalculator(
      members,
      (firstOnly ? members.slice(0, 1) : members).map(({ key }) =>
        conditionalEntries('enemy', key, null)('isStunned', stunned)
      )
    )
  const first = make(0)
  const second = make(1)
  return members.map(({ key }) => {
    const hit = listedTargets(first, key).find(
      ({ tag }) => tag.skillType1 === 'basicSkill' && dimensions.has(tag.q)
    )
    assert(hit, `Missing Basic row for ${key}`)
    const value = (c) => c.withTag({ src: key, dst: key }).compute(hit).val
    const a = value(first),
      b = value(second)
    assert(
      Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0,
      `${key} ${hit.tag.name}`
    )
    assert.equal(value(first), a)
    return { dimension: hit.tag.q, changed: a !== b }
  })
}
const baseline = squads.flatMap((members) => sample(members, true))
const results = squads.flatMap((members) => sample(members))
console.log({
  trios: squads.length,
  memberReads: results.length,
  stunChangedFirstOnly: baseline.filter((x) => x.changed).length,
  stunChangedAll: results.filter((x) => x.changed).length,
  dimensions: [...new Set(results.map((x) => x.dimension))],
})
const times = Array.from({ length: 5 }, () => {
  const start = performance.now()
  for (const members of squads) sample(members)
  return Math.round(performance.now() - start)
})
console.log({
  warmMilliseconds: times,
  median: [...times].sort((a, b) => a - b)[2],
})
