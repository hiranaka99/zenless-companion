import { defineConfig } from '@playwright/test'
import config from './playwright.config.mjs'

export default defineConfig(config, {
  testMatch: '**/*.windows.mts',
  outputDir: `${config.outputDir}-windows`,
  // Keep the filter here so the Windows shell cannot reinterpret the tag.
  grepInvert: process.env['CI'] ? /@interactive/ : undefined,
  workers: 1,
})
