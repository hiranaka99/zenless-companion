import { resolve } from 'node:path'

// Only standalone Vitest needs to request the Nx dependency itself.
export const searchTestSetup = process.env['NX_TASK_TARGET_PROJECT']
  ? undefined
  : resolve(import.meta.dirname, 'scripts/prepare-zzz-wasm.mjs')
