import { defineConfig } from 'vitest/config'
import { searchTestSetup, zzzSearch } from '../../../tools/zzzSearch.mjs'

export default defineConfig({
  plugins: [zzzSearch()],
  resolve: { tsconfigPaths: true },
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/zzz/page-plan',
  test: {
    globalSetup: searchTestSetup,
    name: 'zzz-page-plan',
    watch: false,
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../../coverage/libs/zzz/page-plan',
    },
  },
})
