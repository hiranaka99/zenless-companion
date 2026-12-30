// Writes the inventory catalog and the names, ranks and pictures of upgrade
// materials, which HakushinData lacks. The pictures come from Nanoka.
// Run it for new game versions and items with a ZenlessData clone
// (see AGENTS.md): `node tools/scripts/upgrade-items.mjs ~/Code/ZenlessData`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const dump = process.argv[2]
if (!dump) throw new Error('Give the path of the ZenlessData clone')
const stats = new URL('../../libs/zzz/stats/src/', import.meta.url)
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

const { tables } = read(new URL('upgradeCosts_gen.json', stats))
// EXP items, then every material of the costs.
const ids = new Set([300001, 300002, 300003, 301001, 301002, 301003])
// Each table starts with an index into patterns, followed by item IDs.
for (const [, ...materials] of tables) for (const id of materials) ids.add(id)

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

// Inventory also shows currencies, batteries, disc and Bangboo materials.
const pictureIds = [
  ...items.map(([id]) => id),
  100,
  101,
  111,
  115,
  116,
  117,
  118,
  119,
  142,
  201,
  301, // W-Engine Chip
  501,
  502,
  503,
  100942,
  100943,
  100944,
  102010,
  102020,
  102030,
  103020,
  103030,
  103040,
  104001,
  104002,
  104003,
  302001,
  302002,
  302003,
  303001,
  303002,
  303003,
].sort((a, b) => a - b)
// Only show currencies and resources with icons. Master Tape and Boopon
// already have pictures in common/item.
const resourceIcons = new Set([...pictureIds, 110, 112])

// Class is the fourth field of ItemTemplateTb. Only index the categories
// displayed in Inventory, and skip names that need game substitutions.
function inventoryGroup(type) {
  if (type === 8) return 'bangboo'
  if ([1, 2, 36].includes(type)) return 'resources'
  if ([12, 13, 14, 17].includes(type)) return 'leveling'
  if ([4, 6, 9, 10, 29, 71, 73, 92].includes(type)) return 'materials'
}
const names = {
  resources: {},
  leveling: {},
  materials: {},
  bangboo: {},
}
for (const row of rows) {
  const [id, key, , type] = Object.values(row)
  const group = inventoryGroup(type)
  if (!group || (group === 'resources' && !resourceIcons.has(id))) continue
  const name = text[key]?.replace(/<[^>]+>/g, '').trim()
  if (
    !name ||
    name.includes('{') ||
    name === 'Item Name' ||
    name.startsWith('test-')
  )
    continue
  names[group][id] = name
}
if (
  names.resources[10] !== 'Denny' ||
  names.resources[301] !== 'W-Engine Chip' ||
  !names.leveling[300001] ||
  !names.bangboo[54001]
)
  throw new Error('Check the item classes and English TextMap')
const source = `https://git.mero.moe/dimbreath/ZenlessData/src/commit/${git('--format=%H')}`
writeFileSync(
  new URL('inventory_gen.json', stats),
  `${JSON.stringify(
    {
      build: git('--format=%s'),
      sources: [
        'FileCfg/ItemTemplateTb',
        'TextMap/TextMap_ENTemplateTb',
        'TextMap/TextMap_ENOverwriteTemplateTb',
      ].map((path) => `${source}/${path}.json`),
      ...names,
    },
    null,
    2
  )}\n`
)

// Boss materials have no picture in ItemTemplateTb, but Nanoka lists them all.
const host = 'https://static.nanoka.cc'
async function get(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} for ${url}`)
  return response
}
const { zzz } = await (await get(`${host}/manifest.json`)).json()
const nanoka = await (await get(`${host}/zzz/${zzz.live}/en/item.json`)).json()
const pictures = new URL(
  '../../libs/zzz/assets/src/common/material/',
  import.meta.url
)
mkdirSync(pictures, { recursive: true })
// Those of bosses are animated: a sheet of frames in cells of this size.
const cell = 156
const lacking = pictureIds.filter(
  (id) => !existsSync(new URL(`${id}.png`, pictures))
)
// A few at a time, to go easy on the host.
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let id = lacking.pop(); id; id = lacking.pop()) {
      const icon = nanoka[id]?.icon
      if (!icon) throw new Error(`Nanoka has no picture of item ${id}`)
      const name = icon
        .split('/')
        .at(-1)
        .replace(/\.png$/, '')
      const picture = await get(`${host}/assets/zzz/${name}.webp`)
      const image = sharp(await picture.arrayBuffer())
      if (nanoka[id].boss)
        image.extract({ left: 0, top: 0, width: cell, height: cell })
      await image
        .resize(128, 128, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toFile(fileURLToPath(new URL(`${id}.png`, pictures)))
    }
  })
)
writeFileSync(
  new URL('index.ts', pictures),
  `// Written by tools/scripts/upgrade-items.mjs. By the game's item ID.
${pictureIds.map((id) => `import m${id} from './${id}.png'`).join('\n')}

const materials: Record<string, string> = {
${pictureIds.map((id) => `  ${id}: m${id},`).join('\n')}
}
export default materials
`
)
