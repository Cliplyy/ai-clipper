// Area: long recordings (> 20 min uses the one-minute section scanner with mediabunny).
// Tagged @slow: decoding 21 minutes of audio takes about a minute on a 2-core CI box.
import { test, expect, openVideo, scan, setStart, setDuration, exportClip, probe, picks } from '../helpers.mjs'

test.describe('@slow long recordings', () => {
  test.setTimeout(300_000)

  test('21-minute recording: section scan finds both late highlights', async ({ page }) => {
    await openVideo(page, 'long.webm')
    await expect(page.locator('#spec')).toHaveText('21:05 · 160 × 90')
    const parts = []
    page.on('console', () => {})
    await page.locator('#scan').click()
    await expect(page.locator('#scanProgress')).toBeVisible()
    await expect(page.locator('#scanMsg')).toContainText('Part ')
    parts.push(await page.locator('#scanMsg').textContent())
    await expect(page.locator('#cancelScan')).toBeHidden({ timeout: 280_000 })
    const list = await picks(page)
    expect(parts[0]).toMatch(/of 22 ·/)
    expect(list.some(p => p.start <= 300.5 && 300.5 < p.end), JSON.stringify(list)).toBe(true)
    expect(list.some(p => p.start <= 1150.5 && 1150.5 < p.end), JSON.stringify(list)).toBe(true)
    await expect(page.locator('#scanProgress')).toBeHidden()
  })

  test('section scan can be cancelled', async ({ page }) => {
    await openVideo(page, 'long.webm')
    await page.locator('#scan').click()
    await expect(page.locator('#scanMsg')).toContainText('Part ')
    await page.locator('#cancelScan').click()
    await expect(page.locator('#scanMsg')).toHaveText('Analysis stopped.')
    await expect(page.locator('#scanProgress')).toBeHidden()
    await page.waitForTimeout(3000) // a stale section must not overwrite the message
    await expect(page.locator('#scanMsg')).toHaveText('Analysis stopped.')
  })

  test.describe('with transcript', () => {
    test.use({ whisper: { chunks: [{ timestamp: [0.5, 2], text: "Let's go!" }] } })
    test('speech timestamps are offset into the right minute', async ({ page }) => {
      await openVideo(page, 'long.webm')
      await scan(page, { mode: 'english' })
      const words = await page.evaluate(() => analysis.words.map(w => w.timestamp))
      expect(words.length).toBe(22)
      words.forEach(([a, b], i) => { expect(a).toBeGreaterThanOrEqual(i * 60); expect(a).toBeLessThan(i * 60 + 5); expect(b).toBeGreaterThan(a) })
    })
  })

  test.describe('without the decoder library', () => {
    test.use({ blockMediabunny: true })
    test('falls back to scene changes when audio decoding is unavailable', async ({ page }) => {
      await openVideo(page, 'long.webm')
      await page.locator('#scan').click()
      await expect(page.locator('#cancelScan')).toBeHidden({ timeout: 120_000 })
      await expect(page.locator('#scanMsg')).toContainText('Audio unavailable.')
    })
  })

  test('a clip from minute 19 exports correctly', async ({ page }, info) => {
    await openVideo(page, 'long.webm')
    await setStart(page, 1148); await setDuration(page, 3)
    const p = probe((await exportClip(page, info, 'long-tail')).file)
    expect(p).toMatchObject({ width: 720, height: 1280 })
    expect(p.headerDuration).toBeGreaterThan(2.5)
  })

  test('timeline zoom stays usable on a long recording', async ({ page }) => {
    await openVideo(page, 'long.webm')
    await setStart(page, 600); await setDuration(page, 10)
    await page.locator('#zoom').click()
    const sel = await page.locator('#selection').boundingBox()
    expect(sel.width, 'selected 10 s visible when zoomed').toBeGreaterThan(30)
  })
})
