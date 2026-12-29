import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  root: __dirname,
  cacheDir: '../../../node_modules/.vite/libs/pando/engine',
  test: {
    name: 'pando-engine',
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../../coverage/libs/pando/engine',
    },
  },
})
