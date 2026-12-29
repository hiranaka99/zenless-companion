// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, resolve } from 'node:path'
import sharp from 'sharp'
import { build } from 'vite'
import { gameImages } from '../gameImages.mjs'

async function buildImages(entry: string) {
  const result = await build({
    configFile: false,
    plugins: [gameImages()],
    root: resolve(__dirname, '..'),
    logLevel: 'error',
    build: {
      assetsInlineLimit: 0,
      manifest: true,
      write: false,
      rolldownOptions: {
        input: resolve(__dirname, '../../../libs/zzz/assets/src', entry),
        preserveEntrySignatures: 'allow-extension',
      },
    },
  })
  if (!('output' in result)) throw new Error('Expected a single build')
  return result.output
}

// This and the W-Engine test below encode an image of every agent or W-Engine in a
// real build. Each takes 0.3 s on its own, but the encoding needs the CPU: the
// W-Engine build alone took up to 23 s on a very busy machine (#665).
it('ships the agent picker artwork as external, transparent WebP at twice its display height', async () => {
  const output = await buildImages('gen/chars/select/index.ts')
  expect(output.some((file) => file.fileName.endsWith('.png'))).toBe(false)
  const images = output.filter((file) => file.fileName.endsWith('.webp'))
  expect(images.every((file) => /\/select-.*\.webp$/.test(file.fileName))).toBe(
    true
  )
  const portrait = images.find(
    (file) =>
      file.type === 'asset' &&
      file.originalFileNames.some((name) => name.endsWith('/Anby/select.png'))
  )
  if (portrait?.type !== 'asset') throw new Error('Missing selection portrait')
  // This portrait was 19 KiB at quality 90. Keep the 2x asset under 16 KiB.
  expect(portrait.source.length).toBeLessThan(16 * 1024)
  expect(await sharp(portrait.source).metadata()).toMatchObject({
    format: 'webp',
    width: 246,
    height: 240,
    hasAlpha: true,
  })
  expect(
    output.some(
      (file) =>
        file.type === 'chunk' && file.code.includes(basename(portrait.fileName))
    )
  ).toBe(true)
}, 60000)

it('ships only 2x thumbnails for 80px W-Engine row artwork', {
  timeout: 60000,
}, async () => {
  const output = await buildImages('wengineThumbnails.mts')
  const thumbnails = output.filter((file) => file.fileName.endsWith('.webp'))
  expect(thumbnails.length).toBeGreaterThan(0)
  // Read the files together. One at a time, a busy machine delays every read.
  await Promise.all(
    thumbnails.map(async (thumbnail) => {
      if (thumbnail.type !== 'asset') throw new Error('Missing thumbnail')
      const original = thumbnail.originalFileNames[0].split('?')[0]
      const { height } = await sharp(
        resolve(__dirname, '..', original)
      ).metadata()
      // Older icons can be smaller than 2x and must not be upscaled.
      expect(await sharp(thumbnail.source).metadata()).toMatchObject({
        format: 'webp',
        height: Math.min(160, height),
        width: Math.min(160, height),
      })
    })
  )
})

it('keeps build machine paths and editor art out of the icon manifest', {
  timeout: 60000,
}, async () => {
  const output = await buildImages('gen/wengines/icon/index.ts')
  expect(output.some((file) => file.fileName.includes('/big-'))).toBe(false)
  const manifest = output.find((file) =>
    file.fileName.endsWith('manifest.json')
  )
  if (manifest?.type !== 'asset') throw new Error('Missing build manifest')
  const assets = JSON.parse(manifest.source.toString())
  expect(
    assets['../../libs/zzz/assets/src/gen/wengines/TheVault/icon.png'].file
  ).toMatch(/\.webp$/)
})

it('scales static rarity badges to twice the largest badge height without cropping', async () => {
  const output = await buildImages('common/rarity/index.ts')
  const badges = output.filter(
    (file) => file.type === 'asset' && file.fileName.endsWith('.webp')
  )
  expect(badges).toHaveLength(3)
  for (const badge of badges) {
    if (badge.type !== 'asset') throw new Error('Missing badge')
    expect(await sharp(badge.source).metadata()).toMatchObject({
      format: 'webp',
      height: 64,
      width: 62,
    })
  }
})

it.each(['frzyc.png', 'van.webp'])(
  'ships the 40px team icon %s at 2x',
  async (file) => {
    const output = await buildImages(`../../page-home/src/teamIcons/${file}`)
    const icon = output.find((file) => file.fileName.endsWith('.webp'))
    if (icon?.type !== 'asset') throw new Error('Missing team icon')
    expect(await sharp(icon.source).metadata()).toMatchObject({
      format: 'webp',
      height: 80,
    })
  }
)

it('reuses unchanged artwork and picks up new pixels at the same path', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'game-images-'))
  const dir = resolve(root, 'libs/zzz/assets/src')
  const entry = resolve(dir, 'index.ts')
  async function render(background: string) {
    await sharp({
      create: { width: 200, height: 200, channels: 3, background },
    })
      .png()
      .toFile(resolve(dir, 'badge.png'))
    const output = await buildImages(entry)
    const images = await Promise.all(
      output.flatMap((file) => {
        if (file.type !== 'asset' || !file.fileName.endsWith('.webp')) return []
        return [
          sharp(file.source)
            .metadata()
            .then(({ height }) => ({
              height,
              bytes: Buffer.from(file.source),
            })),
        ]
      })
    )
    return images.sort((a, b) => a.height - b.height)
  }

  try {
    await mkdir(dir, { recursive: true })
    await writeFile(
      entry,
      `
      export { default as normal } from './badge.png'
      export { default as thumbnail } from './badge.png?thumbnail'
    `
    )
    const first = await render('red')
    expect(first.map(({ height }) => height)).toEqual([64, 160])
    expect(await render('red')).toEqual(first)
    const changed = await render('blue')
    expect(changed.map(({ height }) => height)).toEqual([64, 160])
    for (const [i, image] of changed.entries())
      expect(image.bytes).not.toEqual(first[i].bytes)
  } finally {
    await rm(root, { force: true, recursive: true })
  }
})
