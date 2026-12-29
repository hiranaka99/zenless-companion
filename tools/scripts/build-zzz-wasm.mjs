import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'

export const crate = resolve(import.meta.dirname, '../../libs/zzz/solver/wasm')
const target = 'wasm32-unknown-unknown'
export const output = (dir) => join(dir, target, 'release/zzz_search.wasm')

export function buildSearch(dir) {
  // Running in the crate selects both the pinned toolchain and SIMD flags.
  execFileSync(
    'cargo',
    ['build', '--locked', '--release', '--target', target, '--target-dir', dir],
    { cwd: crate, stdio: 'inherit' }
  )
  return output(dir)
}

if (import.meta.main && process.env.ZZZ_WASM !== '0')
  buildSearch(join(crate, 'target'))
