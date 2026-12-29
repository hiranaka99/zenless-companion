import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { buildSearch, crate, output } from './build-zzz-wasm.mjs'
import prepareSearch from './prepare-zzz-wasm.mjs'

execFileSync('rustc', ['--version'], { cwd: crate, stdio: 'inherit' })
const dir = join(crate, 'target')
const file = output(dir)
delete process.env.ZZZ_WASM
prepareSearch()
const binary = readFileSync(file)
rmSync(file)
prepareSearch()
assert(binary.equals(readFileSync(file)), 'Nx failed to restore Search WASM')
const clean = mkdtempSync(join(dir, 'rebuild-'))
try {
  assert(
    binary.equals(readFileSync(buildSearch(clean))),
    'Release builds differ'
  )
  console.log(
    'Reproducible zzz_search.wasm SHA-256',
    createHash('sha256').update(binary).digest('hex')
  )
} finally {
  rmSync(clean, { recursive: true, force: true })
}
