// Firefox / WebKit smoke test. Not runnable in the sandbox used for the first QA pass
// (Playwright browser downloads were blocked). Run: npx playwright test --project=firefox --project=webkit
import { test, expect, openVideo, setDuration } from '../helpers.mjs'

test('opens, previews and exports a clip', async ({ page }) => {
  await openVideo(page, 'gameplay.webm')
  await setDuration(page, 2)
  await page.locator('#save').click()
  await expect(page.locator('#result')).toHaveAttribute('href', /^blob:/, { timeout: 30_000 })
})
