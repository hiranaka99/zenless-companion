import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, extname, relative, resolve } from 'node:path'
import { normalizePath, type Plugin } from 'vite'

// CSS pixels at the largest use of each asset. The encoder keeps the original
// proportions and never enlarges smaller sources (including older W-Engines).
function displayHeight(id: string) {
  if (id.includes('/gen/chars/')) {
    switch (basename(id)) {
      case 'full.png':
        return 600
      case 'select.png':
        return 120
      case 'circle.png':
        return 64
      case 'interknot.png':
        return 80
    }
  }
  if (id.includes('/gen/wengines/')) return 256
  if (id.includes('/gen/discs/')) return 150
  if (id.includes('/gen/bangboos/')) return 100
  if (id.includes('/common/faction/') || id.includes('/common/specialty/'))
    return 80
  if (id.includes('/common/item/') || id.includes('/common/bangboo/')) return 64
  if (id.includes('/common/material/')) return 48
  if (id.endsWith('/common/drive.png')) return 129 * 1.96
  if (id.endsWith('/full-sc.png')) return 300
  if (id.endsWith('/card-sc.png')) return 400
  if (id.includes('/teamIcons/')) return 40
  return 32
}

const cache = resolve(import.meta.dirname, '../../tmp/game-images')

async function webp(path: string, height: number) {
  const [{ default: sharp }, input] = await Promise.all([
    import('sharp'),
    readFile(path),
  ])
  const resize = { height, withoutEnlargement: true }
  const options = { quality: 82 }
  const key = createHash('sha256')
    .update(JSON.stringify([sharp.versions, resize, options]))
    .update(input)
    .digest('hex')
  const file = resolve(cache, `${key}.webp`)
  try {
    return await readFile(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  const bytes = await sharp(input).resize(resize).webp(options).toBuffer()
  // Separate Vite builds can encode the same source concurrently. Only make
  // a complete file visible to the other readers.
  const temporary = `${file}.${randomUUID()}`
  try {
    await writeFile(temporary, bytes)
    await rename(temporary, file)
  } finally {
    await rm(temporary, { force: true })
  }
  return bytes
}

export function gameImages(): Plugin {
  return {
    name: 'zzz-game-images',
    apply: 'build',
    enforce: 'pre',
    async buildStart() {
      await mkdir(cache, { recursive: true })
    },
    load: {
      filter: {
        id: /\/libs\/zzz\/(?:(?:assets\/src|ui\/src\/Disc\/DiscEditor)\/.*\.png|page-home\/src\/teamIcons\/.*\.(?:png|webp))(?:\?thumbnail)?$/,
      },
      async handler(id) {
        const [path, variant] = id.split('?')
        const thumbnail = variant === 'thumbnail'
        const source = await webp(
          path,
          Math.ceil(2 * (thumbnail ? 80 : displayHeight(path)))
        )
        const ref = this.emitFile({
          type: 'asset',
          name: `${basename(path, extname(path))}${thumbnail ? '-thumbnail' : ''}.webp`,
          originalFileName: normalizePath(relative(import.meta.dirname, id)),
          source,
        })
        return `export default import.meta.ROLLUP_FILE_URL_${ref}`
      },
    },
  }
}
