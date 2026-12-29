import { dirname } from 'node:path'
import { type CreateNodes, createNodesFromFiles } from '@nx/devkit'

const inputs = [
  'default',
  '{workspaceRoot}/biome.json',
  { externalDependencies: ['@biomejs/biome'] },
]
const targets = {
  lint: {
    command: 'biome lint --diagnostic-level=warn {projectRoot}',
    cache: true,
    inputs: [...inputs, '{workspaceRoot}/plugin/biome/*.grit'],
  },
  format: {
    command: 'biome format {projectRoot}',
    cache: true,
    inputs,
  },
}

export const createNodesV2: CreateNodes = [
  '**/project.json',
  (configFiles, options, context) =>
    createNodesFromFiles(
      (configFile) => ({ projects: { [dirname(configFile)]: { targets } } }),
      configFiles,
      options,
      context
    ),
]
