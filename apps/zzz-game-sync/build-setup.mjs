#!/usr/bin/env node
/**
 * Builds the program that installs the Game sync service: both service
 * executables with real capture, then the setup program that carries them.
 */
import { spawnSync } from 'node:child_process'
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
  if (status) process.exit(status)
}

build('fetcher-capture', ['--features', 'real-capture'])
build('fetcher-service', ['--features', 'real-capture'])
build('fetcher-setup', [], {
  FETCHER_SERVICE_EXE: join(release, 'fetcher-service.exe'),
  FETCHER_CAPTURE_EXE: join(release, 'fetcher-capture.exe'),
})
console.log(
  `Built ${join(release, 'fetcher-service-setup.exe')}. It is not signed.`
)
