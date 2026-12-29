import { resolve } from 'node:path'
import type { Plugin } from 'vite'

// Only standalone Vitest needs to request the Nx dependency itself.
export const searchTestSetup =
  process.env['ZZZ_WASM'] !== '0' && !process.env['NX_TASK_TARGET_PROJECT']
    ? resolve(import.meta.dirname, 'scripts/prepare-zzz-wasm.mjs')
    : undefined

export function zzzSearch(compare = false): Plugin {
  const typescript = process.env['ZZZ_WASM'] === '0'
  return {
    name: 'zzz-search',
    config() {
      // Differential tests explicitly create a second, Rust-backed solver.
      if (!typescript && !compare) return undefined
      return {
        resolve: {
          alias: {
            '@zenless-companion/zzz/solver/backend': resolve(
              import.meta.dirname,
              '../libs/zzz/solver/src/typescript.mts'
            ),
          },
        },
      }
    },
  }
}
