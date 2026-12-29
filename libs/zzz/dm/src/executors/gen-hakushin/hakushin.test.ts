import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { getDataFromHakushin } from './hakushin'

it('downloads a snapshot with at most ten requests in flight across all categories', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hakushin-'))
  let active = 0
  let peak = 0
  const index = Object.fromEntries(
    Array.from({ length: 12 }, (_, id) => [id, { en: 'Preview' }])
  )
  vi.stubGlobal('fetch', async (url: string) => {
    peak = Math.max(peak, ++active)
    await new Promise<void>((resolve) => setImmediate(resolve))
    active--
    return Response.json(url.includes('/en/') ? { level_exp: [1, 2] } : index)
  })
  try {
    await getDataFromHakushin(root)
    expect(peak).toBeLessThanOrEqual(10)
    const read = (file: string) =>
      JSON.parse(readFileSync(join(root, file), 'utf8'))
    expect(read('monster.json')['11']).toEqual({ EN: 'Preview' })
    expect(read('weapon/11.json')).toEqual({ LevelEXP: [1, 2] })
    expect(read('noun.json')).toEqual({ LevelEXP: [1, 2] })
  } finally {
    vi.unstubAllGlobals()
    rmSync(root, { recursive: true, force: true })
  }
})
