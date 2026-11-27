import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './artifacts/browser',
  workers: 1,
  reporter: 'list',
  use: {
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:4173/AI_Money_Flow/',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort --base=/AI_Money_Flow/',
    url: 'http://127.0.0.1:4173/AI_Money_Flow/',
    reuseExistingServer: false,
    timeout: 30000,
  },
})
