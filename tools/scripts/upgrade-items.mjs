// Writes the names, ranks and pictures of the upgrade materials, which
// HakushinData lacks. The pictures come from Nanoka.
// Run it when `upgradeCosts_gen.json` has a new item, with a ZenlessData clone
// (see AGENTS.md): `node tools/scripts/upgrade-items.mjs ~/Code/ZenlessData`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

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
const pictureIds = items.map(([id]) => id)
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
