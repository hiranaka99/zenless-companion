// Writes the names and ranks of the upgrade materials, which HakushinData lacks.
// Run it when `upgradeCosts_gen.json` has a new item, with a ZenlessData clone
// (see AGENTS.md): `node tools/scripts/upgrade-items.mjs ~/Code/ZenlessData`.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const dump = process.argv[2]
if (!dump) throw new Error('Give the path of the ZenlessData clone')
const stats = new URL('../../libs/zzz/stats/src/', import.meta.url)
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

const { agents, wengines } = read(new URL('upgradeCosts_gen.json', stats))
// EXP items, then every material of the costs.
const ids = new Set([300001, 300002, 300003, 301001, 301002, 301003])
for (const steps of [
  ...Object.values(agents).flatMap((agent) => Object.values(agent)),
  ...Object.values(wengines),
])
  for (const step of steps) for (const id in step) ids.add(Number(id))

const text = {
  ...read(`${dump}/TextMap/TextMap_ENTemplateTb.json`),
  // Newer texts are only in here.
  ...read(`${dump}/TextMap/TextMap_ENOverwriteTemplateTb.json`),
}
const [rows] = Object.values(read(`${dump}/FileCfg/ItemTemplateTb.json`))
// Field names change between builds: the ID comes first, then the name, then
// the rank, where 1 is C and 4 is S.
const items = rows
  .map((row) => Object.values(row))
  .filter(([id]) => ids.delete(id))
  .map(([id, nameKey, rank]) => {
    const name = text[nameKey]
    if (!name || !'CBAS'[rank - 1]) throw new Error(`Can't read item ${id}`)
    return [id, { name, rank: 'CBAS'[rank - 1] }]
  })
  .sort(([a], [b]) => a - b)
if (ids.size) throw new Error(`Items not found: ${[...ids]}`)

const git = (...args) =>
  execFileSync('git', ['-C', dump, 'log', '-1', ...args], {
    encoding: 'utf8',
  }).trim()
writeFileSync(
  new URL('upgradeItems.ts', stats),
  `// Written by tools/scripts/upgrade-items.mjs from ZenlessData build
// ${git('--format=%s')}, ItemTemplateTb with the English TextMap:
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/${git('--format=%H')}/FileCfg/ItemTemplateTb.json

export type ItemRank = 'S' | 'A' | 'B' | 'C'

export const upgradeItems: Record<string, { name: string; rank: ItemRank }> = {
${items.map(([id, item]) => `  ${id}: ${JSON.stringify(item)},`).join('\n')}
}
`
)
