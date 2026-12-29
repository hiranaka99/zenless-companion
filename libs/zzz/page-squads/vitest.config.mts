import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/zzz/page-squads',
  test: {
    name: 'zzz-page-squads',
    watch: false,
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../../coverage/libs/zzz/page-squads',
    },
  },
})
