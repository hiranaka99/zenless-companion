import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  root: __dirname,
  cacheDir: '../../../node_modules/.vite/libs/game-opt/solver',
  test: {
    name: 'game-opt-solver',
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../../coverage/libs/game-opt/solver',
    },
  },
})
