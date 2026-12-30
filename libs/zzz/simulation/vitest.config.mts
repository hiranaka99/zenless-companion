import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/zzz/simulation',
  test: {
    name: 'zzz-simulation',
    watch: false,
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../../coverage/libs/zzz/simulation',
    },
  },
})
