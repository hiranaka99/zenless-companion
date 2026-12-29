import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/zzz/synergy',
  test: {
    name: 'zzz-synergy',
    watch: false,
    globals: true,
    environment: 'jsdom',
    coverage: {
      reportsDirectory: '../../../coverage/libs/zzz/synergy',
    },
  },
})
