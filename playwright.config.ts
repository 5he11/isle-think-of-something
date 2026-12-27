import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { testPin } from './e2e/fixture'
const state = '.wrangler/e2e-' + crypto.randomUUID()
const baseURL = 'http://127.0.0.1:4216'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 90000,
  use: { baseURL, actionTimeout: 7500 },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: {
          executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
        },
        viewport: { width: 1024, height: 768 },
        hasTouch: true,
      },
    },
    {
      name: 'firefox',
      testIgnore: ['**/accessibility.spec.ts', '**/install.spec.ts'],
      use: { browserName: 'firefox', viewport: { width: 1366, height: 850 } },
    },
    {
      name: 'webkit',
      testIgnore: ['**/accessibility.spec.ts', '**/install.spec.ts'],
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        reducedMotion: 'reduce',
      },
    },
  ],
  webServer: {
    command:
      'npx wrangler d1 migrations apply DB --local --persist-to ' +
      state +
      ' && npx wrangler dev --config dist/isle_think_of_something/wrangler.json --local --ip 127.0.0.1 --port 4216 --persist-to ' +
      state +
      ' --var "PARENT_PIN:' +
      testPin +
      '"',
    url: baseURL + '/api/game',
    timeout: 90000,
    reuseExistingServer: false,
  },
})
