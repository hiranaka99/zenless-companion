import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  root: __dirname,
  cacheDir: '../../../node_modules/.vite/libs/game-opt/engine',
  test: {
    name: 'game-opt-engine',
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../../coverage/libs/game-opt/engine',
    },
  },
})
