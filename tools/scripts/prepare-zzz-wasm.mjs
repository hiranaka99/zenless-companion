import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

// Standalone Vitest and startup checks don't have Nx task dependencies.
export default function prepareSearch() {
  if (process.env.ZZZ_WASM === '0') return
  execFileSync(
    process.execPath,
    [
      createRequire(import.meta.url).resolve('nx'),
      'run',
      'zzz-solver:build-wasm',
    ],
    { cwd: resolve(import.meta.dirname, '../..'), stdio: 'inherit' }
  )
}
