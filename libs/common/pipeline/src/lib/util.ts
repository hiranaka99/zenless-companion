import { spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { type Tree, workspaceRoot } from '@nx/devkit'

/** Only uses `path` to pick the parser. Writes nothing. */
export async function formatText(path: string, text: string): Promise<string> {
  // Use a synthetic filename even for paths excluded by the repository config.
  const stdinFilePath = join(workspaceRoot, `temp${extname(path)}`)
  return runBiome([`--stdin-file-path=${stdinFilePath}`], text)
}

function runBiome(args: string[], input?: string): Promise<string> {
  const biomePath = join(
    workspaceRoot,
    'node_modules',
    '@biomejs',
    'biome',
    'bin',
    'biome'
  )
  const biomeConfigPath = join(workspaceRoot, 'biome.json')
  return new Promise((resolve, reject) => {
    const spawnedProcess = spawn(process.execPath, [
      biomePath,
      'check',
      `--config-path=${biomeConfigPath}`,
      '--fix',
      ...args,
    ])

    let data = ''
    let error = ''

    spawnedProcess.stdout.setEncoding('utf8').on('data', (chunk) => {
      data += chunk
    })

    spawnedProcess.stderr.setEncoding('utf8').on('data', (err) => {
      error += err
    })

    spawnedProcess.on('close', (code: number | null) => {
      if (code === 0) {
        resolve(data)
      } else {
        reject(new Error(`Process exited with code ${code}: ${error}`))
      }
    })

    spawnedProcess.on('error', reject)
    spawnedProcess.stdin.on('error', reject)
    spawnedProcess.stdin.end(input)
  })
}

export function writeFileIfChanged(filename: string, content: string | Buffer) {
  const bytes = typeof content === 'string' ? Buffer.from(content) : content
  if (existsSync(filename) && readFileSync(filename).equals(bytes)) return
  mkdirSync(dirname(filename), { recursive: true })
  writeFileSync(filename, bytes)
}

/** Format the whole batch before publishing any output. */
export async function formatAndWriteFiles(
  files: Record<string, string>,
  header = '',
  tree?: Tree
) {
  const entries = Object.entries(files)
  if (!entries.length) return
  const tmp = join(workspaceRoot, 'tmp')
  mkdirSync(tmp, { recursive: true })
  const dir = mkdtempSync(join(tmp, 'biome-'))
  try {
    const staged = entries.map(([filename, source], i) => {
      const path = join(dir, `${i}${extname(filename)}`)
      writeFileSync(path, source)
      return { filename, path }
    })
    // tmp is gitignored. Only give Biome our private staging directory.
    // Tracked audit tables still need Biome's compact array formatting.
    await runBiome(['--vcs-enabled=false', '--json-linter-enabled=false', dir])
    for (const { filename, path } of staged) {
      const content = header + readFileSync(path, 'utf8')
      if (tree) tree.write(filename, content)
      else writeFileIfChanged(filename, content)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function dumpFile(filename: string, obj: unknown) {
  writeFileIfChanged(filename, JSON.stringify(obj, undefined, 2))
}

/** Writes an index.ts that imports these images by name, for each folder */
export async function writeImageIndexes(
  folders: Record<string, Record<string, string>>
) {
  const files: Record<string, string> = {}
  for (const [path, images] of Object.entries(folders))
    files[`${path}/index.ts`] = `
${Object.entries(images)
  .map(([key, file]) => `import ${key} from '${file}'`)
  .join('\n')}

const data = {
${Object.keys(images)
  .sort()
  .map((key) => `  ${key},`)
  .join('\n')}
} as const
export default data
`
  // Keep the header outside Biome's import sorting to preserve the original bytes.
  await formatAndWriteFiles(files, '// This is a generated index file.\n')
}
