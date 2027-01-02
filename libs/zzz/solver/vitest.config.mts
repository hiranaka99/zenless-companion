import { defineConfig } from 'vitest/config'
import { searchTestSetup } from '../../../tools/zzzSearch.mjs'

export default defineConfig({
  root: import.meta.dirname,
  resolve: { tsconfigPaths: true },
  cacheDir: '../../../node_modules/.vite/libs/zzz/solver',
  test: {
    globalSetup: searchTestSetup,
    name: 'zzz-solver',
    watch: false,
  },
})
