#!/usr/bin/env node
/**
 * Build the services and check their variant before putting them in setup.
 * Synthetic unless --real is given. Real capture is for private kits only.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = import.meta.dirname
const args = process.argv.slice(2)
const real = args.includes('--real')
if (real && process.env.CI) throw new Error('Real capture is never built in CI')
const variant = real ? 'real' : 'synthetic'
// Apart from ordinary builds, which use other features and the DLL runtime.
// Each variant has its own, so one can never be packed as the other.
const target = join(root, 'target', real ? 'setup-real' : 'setup')
const release = join(target, 'release')

function build(name, options, env = {}) {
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
      ...options,
    ],
    { cwd: root, env: { ...process.env, ...env }, stdio: 'inherit' }
  )
  if (error) throw error
  if (status !== 0) process.exit(status ?? 1)
}

// Only execute our own builds. For signed copies require the hashes recorded
// by the signing step, then check that setup embeds those same bytes.
function checkService(name, expectedHash) {
  const path = join(from, name + '.exe')
  const bytes = readFileSync(path)
  if (mode === '--pack') {
    const hash = createHash('sha256').update(bytes).digest('hex')
    if (hash !== expectedHash?.toLowerCase()) {
      throw new Error(`Unexpected signed payload: ${path}`)
    }
  }
  const result = spawnSync(path, [`--check-${variant}`], {
    timeout: 10000,
    encoding: 'utf8',
  })
  if (result.error) throw result.error
  if (result.status !== 0 || result.stdout.trim() !== `${name} ${variant}`) {
    throw new Error(`Not a ${variant} build: ${path}`)
  }
  console.log(`Checked ${variant} build: ${path}`)
  return bytes
}

const [mode, directory, serviceHash, captureHash] = args.filter(
  (arg) => arg !== '--real'
)
if (mode !== '--pack') {
  const capture = ['--features', real ? 'real-capture' : 'service']
  build('fetcher-capture', ['--no-default-features', ...capture])
  const service = real ? ['--features', 'real-capture'] : []
  build('fetcher-service', ['--no-default-features', ...service])
}
const from = mode === '--pack' ? directory : release
const payload = [
  checkService('fetcher-service', serviceHash),
  checkService('fetcher-capture', captureHash),
]
if (mode !== '--services') {
  build('fetcher-setup', [], {
    FETCHER_SERVICE_EXE: join(from, 'fetcher-service.exe'),
    FETCHER_CAPTURE_EXE: join(from, 'fetcher-capture.exe'),
    GAME_SYNC_SIGNER: mode === '--pack' ? join(from, 'signer.cer') : undefined,
  })
  const setup = join(release, 'fetcher-service-setup.exe')
  if (mode === '--pack') {
    // Don't sign a stale Cargo output if the inputs or build cache changed.
    payload.push(readFileSync(join(from, 'signer.cer')))
  }
  const bytes = readFileSync(setup)
  for (const file of payload) {
    if (!bytes.includes(file)) {
      throw new Error('Setup did not embed the checked payload')
    }
  }
  console.log(`Built unsigned ${setup}`)
}
