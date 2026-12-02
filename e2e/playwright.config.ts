import { defineConfig, devices } from '@playwright/test'
import { loadLocalEnv, resolveBaseUrl, resolveE2eCredentials } from './src/config.ts'

loadLocalEnv(new URL('.env.local', import.meta.url))
const baseURL = resolveBaseUrl(process.env)
resolveE2eCredentials(process.env)

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
