import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PORT || 4173)
// Playwright's bundled Chromium lacks H.264/AAC. Prefer a real Chrome build.
// CHROME_PATH overrides; otherwise use the "chrome" channel when installed.
const chrome = process.env.CHROME_PATH
  ? { launchOptions: { executablePath: process.env.CHROME_PATH } }
  : { channel: 'chrome' }
const media = { launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] } }
const merge = (a, b) => ({ ...a, ...b, launchOptions: { ...(a.launchOptions || {}), ...(b.launchOptions || {}), args: [...(a.launchOptions?.args || []), ...(b.launchOptions?.args || [])] } })

export default defineConfig({
  testDir: './specs',
  globalSetup: './media.mjs',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1, // real-time export + one shared media cache; keep deterministic
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: { command: `node server.mjs`, url: `http://127.0.0.1:${port}/studio`, reuseExistingServer: !process.env.CI, env: { PORT: String(port) } },
  projects: [
    { name: 'desktop-chrome', use: merge({ ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, merge(chrome, media)), testIgnore: /responsive/ },
    { name: 'responsive', use: merge({ ...devices['Desktop Chrome'] }, merge(chrome, media)), testMatch: /responsive/ },
    // Firefox / WebKit: run with `--project=firefox` etc. where Playwright browsers can be installed.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /cross-browser/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /cross-browser/ },
  ],
})
