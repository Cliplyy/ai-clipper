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
    expect(colour(pixel(on.file, 1.5, 40, 910))).toBe('black') // boxed caption ends at 74% height (above platform UI)
    await showPanel(page, 'captions')
    await page.locator('#burn').uncheck()
    const off = await exportClip(page, info, 'captions-off')
    expect(colour(pixel(off.file, 1.5, 40, 910))).toBe('green')
  })

  test('preview caption sits where the export draws it', async ({ page }) => {
    await transcribed(page)
    await at(page, 2.5)
    const previewCentre = await page.evaluate(() => {
      const s = document.getElementById('stage').getBoundingClientRect(), c = document.getElementById('sub').getBoundingClientRect()
      return (c.top + c.height / 2 - s.top) / s.height
    })
    const exportCentre = await page.evaluate(() => { const box = Math.round(CAPTION_SIZE * 1.26) + 24; return (1280 * 0.74 - box / 2) / 1280 }) // one-line box ending at 74 %
    expect(Math.abs(previewCentre - exportCentre), `preview ${previewCentre.toFixed(3)} vs export ${exportCentre.toFixed(3)}`).toBeLessThan(0.05)
  })

  test('long caption lines fit inside the exported frame', async ({ page }) => {
    // Export must wrap/shrink instead of squeezing glyphs with fillText(maxWidth).
    await transcribed(page)
    const layout = await page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d'), max = 720 - 100
      const r = captionLayout(ctx, 'Unbelievable incredible extraordinary championship performance', max)
      ctx.font = r.font
      return { size: r.size, lines: r.lines, widest: Math.max(...r.lines.map(l => ctx.measureText(l).width)) / max }
    })
    expect(layout.lines.length).toBeLessThanOrEqual(2)
    expect(layout.size, 'font size stays legible').toBeGreaterThanOrEqual(28)
    expect(layout.widest, 'no horizontal squeeze').toBeLessThanOrEqual(1)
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
