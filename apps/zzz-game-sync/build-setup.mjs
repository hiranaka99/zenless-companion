#!/usr/bin/env node
/**
 * Builds the program that installs the Game sync service: both service
 * executables with real capture, then the setup program that carries them.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = import.meta.dirname
// Apart from ordinary builds, which use other features and the DLL runtime.
const target = join(root, 'target', 'setup')
const release = join(target, 'release')

function build(name, args, env = {}) {
  const { error, status } = spawnSync(
    'cargo',
    [
      // Windows does not ship the Visual C++ runtime.
      '--config',
      "build.rustflags=['-C','target-feature=+crt-static']",
      'build',
      '--release',
      '--locked',
      '--bins',
      '--target-dir',
      target,
      '-p',
      name,
      ...args,
    ],
    { cwd: root, env: { ...process.env, ...env }, stdio: 'inherit' }
  )
  if (error) throw error
  if (status !== 0) process.exit(status ?? 1)
}

// The pilot signs copies, never Cargo's cached binaries. Only the packaging
// step runs with the signed payload paths and the public certificate.
const [mode, directory] = process.argv.slice(2)
if (mode !== '--pack') {
  build('fetcher-capture', ['--features', 'real-capture'])
  build('fetcher-service', ['--features', 'real-capture'])
}
if (mode !== '--services') {
  const from = mode === '--pack' ? directory : release
  build('fetcher-setup', [], {
    FETCHER_SERVICE_EXE: join(from, 'fetcher-service.exe'),
    FETCHER_CAPTURE_EXE: join(from, 'fetcher-capture.exe'),
    GAME_SYNC_SIGNER: mode === '--pack' ? join(from, 'signer.cer') : undefined,
  })
  const setup = join(release, 'fetcher-service-setup.exe')
  if (mode === '--pack') {
    // Don't sign a stale Cargo output if the inputs or build cache changed.
    const bytes = readFileSync(setup)
    for (const name of [
      'fetcher-service.exe',
      'fetcher-capture.exe',
      'signer.cer',
    ]) {
      if (!bytes.includes(readFileSync(join(from, name)))) {
        throw new Error(`Setup did not embed ${name}`)
      }
    }
  }
  console.log(`Built unsigned ${setup}`)
}
