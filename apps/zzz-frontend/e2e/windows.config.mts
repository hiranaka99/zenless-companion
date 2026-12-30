import { defineConfig } from '@playwright/test'
import config from './playwright.config.mjs'

export default defineConfig(config, {
  testMatch: '**/*.windows.mts',
  outputDir: `${config.outputDir}-windows`,
  workers: 1,
})
