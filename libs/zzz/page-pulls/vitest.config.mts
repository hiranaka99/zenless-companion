import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: import.meta.dirname,
  resolve: { tsconfigPaths: true },
  cacheDir: '../../../node_modules/.vite/libs/zzz/page-pulls',
  test: {
    name: 'zzz-page-pulls',
    watch: false,
    globals: true,
  },
})
