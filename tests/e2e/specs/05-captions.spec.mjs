// Area: captions (transcript editing, preview, burn-in, SRT). Whisper is stubbed.
import fs from 'node:fs'
import { test, expect, openVideo, scan, showPanel, setDuration, setStart, exportClip, pixel, colour, storedRows } from '../helpers.mjs'

test.use({ whisper: { chunks: [{ timestamp: [2, 4], text: 'Watch this play.' }, { timestamp: [11.6, 13], text: 'No way, clutch!' }] } })

async function transcribed(page) {
  await openVideo(page, 'gameplay.webm')
  await scan(page, { mode: 'english' })
  await showPanel(page, 'captions')
  await expect(page.locator('#captionTools')).toBeVisible()
}
const at = (page, t) => page.evaluate(async t => { v.pause(); v.currentTime = t; await new Promise(r => v.addEventListener('seeked', r, { once: true })); v.dispatchEvent(new Event('timeupdate')) }, t)

test.describe('captions', () => {
  test('without a transcript the panel asks for a language', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await showPanel(page, 'captions')
    await expect(page.locator('#noText')).toBeVisible()
    await page.locator('#chooseAI').click()
    await expect(page.locator('#scanMsg')).toContainText('Select AI · English or AI · Norwegian')
  })

  test('transcript lines are listed, searchable and jump to their time', async ({ page }) => {
    await transcribed(page)
    await expect(page.locator('#lines textarea')).toHaveCount(2)
    await page.locator('#findText').fill('clutch')
    await expect(page.locator('#lines textarea')).toHaveCount(1)
    await page.locator('#lines button').first().click()
    expect(await page.evaluate(() => v.currentTime)).toBeCloseTo(11.6, 1)
    await page.locator('#findText').fill('nothing-matches')
    await expect(page.locator('#lines')).toHaveText('No matches')
  })

  test('edited caption text shows in the preview', async ({ page }) => {
    await transcribed(page)
    await page.locator('#lines textarea').first().fill('Edited line')
    await at(page, 2.5)
    await expect(page.locator('#sub')).toHaveText('Edited line')
    await page.locator('#burn').uncheck()
    await expect(page.locator('#sub')).toHaveText('')
  })

  test('SRT timings are relative to the clip start', async ({ page }) => {
    await transcribed(page)
    await setStart(page, 1); await setDuration(page, 15)
    await showPanel(page, 'captions')
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#srt').click()])
    const text = fs.readFileSync(await download.path(), 'utf8')
    expect(download.suggestedFilename()).toBe('cliply-1.srt')
    expect(text).toContain('1\n00:00:01,000 --> 00:00:03,000\nWatch this play.')
    expect(text).toContain('2\n00:00:10,600 --> 00:00:12,000\nNo way, clutch!')
  })

  test('captions are burned into the export only when enabled', async ({ page }, info) => {
    await transcribed(page)
    await setStart(page, 1); await setDuration(page, 4)
    await showPanel(page, 'captions')
    await page.locator('#lines textarea').first().fill('BURN TEST')
    const on = await exportClip(page, info, 'captions-on')
    expect(colour(pixel(on.file, 1.5, 40, 970))).toBe('black') // caption box (rgba .78 black) at 74% height
    await showPanel(page, 'captions')
    await page.locator('#burn').uncheck()
    const off = await exportClip(page, info, 'captions-off')
    expect(colour(pixel(off.file, 1.5, 40, 970))).toBe('green')
  })

  test('preview caption sits where the export draws it', async ({ page }) => {
    await transcribed(page)
    await at(page, 2.5)
    const previewCentre = await page.evaluate(() => {
      const s = document.getElementById('stage').getBoundingClientRect(), c = document.getElementById('sub').getBoundingClientRect()
      return (c.top + c.height / 2 - s.top) / s.height
    })
    const exportCentre = (Math.min(1280 * 0.74, 1280 - 78) + 39) / 1280
    expect(Math.abs(previewCentre - exportCentre), `preview ${previewCentre.toFixed(3)} vs export ${exportCentre.toFixed(3)}`).toBeLessThan(0.05)
  })

  test('long caption lines fit inside the exported frame', async ({ page }) => {
    test.fail(true, 'QA-07: export squeezes long captions onto one line; preview wraps. See docs/QA_REPORT.md')
    // Export draws one line with fillText(maxWidth); preview wraps. Five long words must stay legible.
    await transcribed(page)
    await page.locator('#lines textarea').first().fill('Unbelievable incredible extraordinary championship performance')
    const widthRatio = await page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d'); c.font = 'bold 43px sans-serif'
      return c.measureText('Unbelievable incredible extraordinary championship performance').width / (720 - 100)
    })
    // >1.4 means fillText squeezes glyphs horizontally to less than ~70% width.
    expect(widthRatio, 'horizontal squeeze factor in export').toBeLessThan(1.4)
  })

  test('caption edits are autosaved with the project', async ({ page }) => {
    await transcribed(page)
    await page.locator('#store').click()
    await expect(page.locator('#store')).toHaveText('Saved ✓')
    await page.locator('#lines textarea').first().fill('Saved caption')
    await expect.poll(async () => (await storedRows(page))[0]?.words?.[0]?.text, { timeout: 5000 }).toBe('Saved caption')
  })

  test('caption text is rendered as text, not HTML', async ({ page }) => {
    await transcribed(page)
    await page.locator('#lines textarea').first().fill('<img src=x onerror="window.__xss=1">')
    await at(page, 2.5)
    expect(await page.evaluate(() => window.__xss)).toBeUndefined()
    await expect(page.locator('#sub img')).toHaveCount(0)
  })
})
