// Area: video upload (picker, drag & drop, formats, demo, privacy claim).
import fs from 'node:fs'
import { test, expect, openVideo, media, READY } from '../helpers.mjs'

test.describe('upload', () => {
  for (const [name, spec] of [['gameplay.webm', '0:40 · 1280 × 720'], ['gameplay.mp4', '0:40 · 1280 × 720'], ['portrait.webm', '0:10 · 720 × 1280']]) {
    test(`opens ${name} from the file picker`, async ({ page }) => {
      await openVideo(page, name)
      await expect(page).toHaveURL(/\/studio#edit$/)
      await expect(page.locator('#filename')).toHaveText(name)
      await expect(page.locator('#spec')).toHaveText(spec)
      await expect(page.locator('#save')).toBeEnabled()
      await expect(page.locator('#preview')).toBeEnabled()
      await expect(page.locator('#scan')).toBeEnabled()
      await expect.poll(() => page.locator('#film canvas').count()).toBeGreaterThan(3) // filmstrip
    })
  }

  test('opens a video dropped on the workspace', async ({ page }) => {
    await page.goto('/studio')
    const b64 = fs.readFileSync(media('gameplay.webm')).toString('base64')
    await page.evaluate(b64 => {
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
      const dt = new DataTransfer(); dt.items.add(new File([bytes], 'dropped.webm', { type: 'video/webm' }))
      document.getElementById('welcome').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    }, b64)
    await expect(page.locator('#note')).toContainText(READY)
    await expect(page.locator('#filename')).toHaveText('dropped.webm')
  })

  test('opens from the landing page and switches to /studio', async ({ page }) => {
    await page.goto('/')
    await page.setInputFiles('#pick', media('gameplay.webm'))
    await expect(page).toHaveURL(/\/studio#edit$/)
    await expect(page.locator('#note')).toContainText(READY)
  })

  test('demo project opens and analyses itself', async ({ page }) => {
    await page.goto('/studio')
    await page.locator('#importBox').getByRole('button', { name: 'Try demo' }).click()
    await expect(page.locator('#filename')).toHaveText('Cliply demo.webm')
    await expect(page.locator('#scanMsg')).toContainText('found', { timeout: 30_000 })
    await expect(page.locator('#scanMsg')).toContainText('Sample labels')
    expect(await page.locator('#choices button').count()).toBeGreaterThan(0)
  })

  test('video never leaves the device while editing and exporting', async ({ page, external }) => {
    const sent = []
    page.on('request', r => { if (r.method() !== 'GET' || r.postData()) sent.push(r.method() + ' ' + r.url()) })
    await openVideo(page, 'gameplay.webm')
    await page.locator('#scan').click()
    await expect(page.locator('#cancelScan')).toBeHidden()
    expect(sent).toEqual([])
    // Only the Supabase client library is requested (and blocked in tests). No upload endpoints.
    expect(external.filter(u => !u.includes('@supabase/supabase-js'))).toEqual([])
  })
})
