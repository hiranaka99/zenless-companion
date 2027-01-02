import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'

test('a new worker picks up edits to an imported module', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'solver-worker-'))
  try {
    const entry = join(dir, 'worker.ts')
    writeFileSync(entry, "import { value } from './value'; postMessage(value)")
    for (const value of [1, 1, 2]) {
      writeFileSync(join(dir, 'value.ts'), `export const value = ${value}`)
      const worker = new SolverWorker(pathToFileURL(entry))
      try {
        expect(await once(worker, 'message')).toEqual([value])
      } finally {
        await worker.terminate()
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
