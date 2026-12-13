import { defineConfig, devices } from '@playwright/test'

// Not the usual ports, so the tests can run next to a mock API that is already started
export const API_PORT = 3105
const APP_PORT = 3100
const baseURL = `http://localhost:${APP_PORT}`

export default defineConfig({
  testDir: './e2e',
  // The tests share the address of the mock API
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
  },
  // The real production version. Each test starts its own mock API: see e2e/fixtures.ts
  webServer: {
    command: `npm run build && npm start -- --port ${APP_PORT}`,
    url: baseURL,
    env: { NEXT_PUBLIC_API_URL: `http://localhost:${API_PORT}` },
    timeout: 180_000,
  },
})
