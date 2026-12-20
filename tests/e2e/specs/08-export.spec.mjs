// Area: export in all three output formats.
import { test, expect, openVideo, showPanel, setDuration, setStart, exportClip, probe, storedRows, notes, watchNotes } from '../helpers.mjs'

const formats = [['vertical', 720, 1280], ['square', 720, 720], ['wide', 1280, 720]]

test.describe('export', () => {
  for (const source of ['gameplay.webm', 'gameplay.mp4']) {
    for (const [aspect, width, height] of formats) {
      test(`${aspect} ${width}×${height} from ${source}`, async ({ page }, info) => {
        await openVideo(page, source)
        await page.locator('#aspect').selectOption(aspect)
        await setStart(page, 11); await setDuration(page, 3)
        const { file, type, elapsed } = await exportClip(page, info, aspect)
        const p = probe(file)
        info.annotations.push({ type: 'measurement', description: `${type} ${p.width}x${p.height} ${p.video}/${p.audio} video ${p.decoded.toFixed(2)}s ${p.fps.toFixed(1)} fps, header ${p.headerDuration.toFixed(2)}s, took ${elapsed.toFixed(1)}s` })
        expect(p).toMatchObject({ width, height })
        expect(p.audio, 'audio track').toBeTruthy()
        expect(p.headerDuration).toBeGreaterThan(2.7); expect(p.headerDuration).toBeLessThan(3.6)
        expect(p.decoded, 'video track should cover the clip').toBeGreaterThan(2.4)
        await expect(page.locator('#result')).toHaveAttribute('download', `gameplay-11s.${type.split('/')[1]}`)
      })
    }
  }

  for (const scene of ['top', 'inset']) {
    // QA-03. Environment-dependent (2-core, no GPU: ~72% coverage). Excluded from `npm test`; run with `npm run test:perf`.
    test(`@perf facecam layout "${scene}" keeps the video track as long as the audio`, async ({ page }, info) => {
      await openVideo(page, 'gameplay.webm')
      await showPanel(page, 'layouts'); await page.locator('#scene').selectOption(scene)
      await setStart(page, 1); await setDuration(page, 3)
      const p = probe((await exportClip(page, info, scene)).file)
      info.annotations.push({ type: 'measurement', description: `${scene}: video ${p.decoded.toFixed(2)}s of ${p.headerDuration.toFixed(2)}s, ${p.fps.toFixed(1)} fps` })
      expect(p.decoded / p.headerDuration, 'video/audio coverage').toBeGreaterThan(0.9)
    })
  }

  test('export is saved to the Exports library', async ({ page }, info) => {
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 2)
    await exportClip(page, info)
    await expect(page.locator('#note')).toHaveText('Saved in Exports on this device.')
    const clips = (await storedRows(page)).filter(r => r.kind === 'clip')
    expect(clips).toHaveLength(1)
    await page.locator('#close').click()
    await page.goto('/studio#exports')
    await expect(page.locator('#cards article')).toHaveCount(1)
    await expect(page.locator('#cards a', { hasText: 'Download' })).toHaveAttribute('download', clips[0].name)
  })

  test('controls are locked while exporting and released after', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 3)
    await page.locator('#save').click()
    for (const id of ['#aspect', '#close', '#scan', '#preview', '#store', '#seek']) await expect(page.locator(id)).toBeDisabled()
    await expect(page.locator('#abort')).toBeVisible()
    await expect(page.locator('#result')).toHaveAttribute('href', /^blob:/, { timeout: 30_000 })
    for (const id of ['#aspect', '#close', '#scan', '#preview', '#store']) await expect(page.locator(id)).toBeEnabled()
  })

  test('export can be cancelled', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 15)
    await page.locator('#save').click()
    await expect(page.locator('#note')).toContainText('Exporting')
    await page.locator('#abort').click()
    await expect(page.locator('#note')).toHaveText('Export cancelled. You can adjust the clip and try again.')
    await expect(page.locator('#result')).not.toHaveAttribute('href', /.+/)
    await expect(page.locator('#save')).toBeEnabled()
    await page.waitForTimeout(500)
    expect((await storedRows(page)).filter(r => r.kind === 'clip')).toHaveLength(0)
  })

  test('a clip at the very end of the video stops at the end', async ({ page }, info) => {
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 15); await setStart(page, 37)
    const p = probe((await exportClip(page, info, 'tail')).file)
    expect(p.headerDuration).toBeLessThan(4)
  })

  test('silent source: the user is told the clip has no audio', async ({ page }, info) => {
    test.fail(true, 'QA-06: "without audio" warning is replaced by "Saved in Exports" within milliseconds. See docs/QA_REPORT.md')
    await openVideo(page, 'silent.webm')
    await setDuration(page, 2)
    const r = await exportClip(page, info, 'silent')
    expect(r.notes).toContain('Export complete without audio. No audio track was captured.')
    await page.waitForTimeout(300)
    // The final, visible status must still carry the warning.
    await expect(page.locator('#note')).toContainText('without audio')
  })

  test('prefers MP4 output when the browser can record it', async ({ page }, info) => {
    test.fail(true, 'QA-02: export picks WebM even when MP4 recording is supported. See docs/QA_REPORT.md')
    // TikTok/Reels/Shorts and iOS Photos handle MP4/H.264 far better than WebM/VP8.
    await openVideo(page, 'gameplay.webm')
    const mp4 = await page.evaluate(() => MediaRecorder.isTypeSupported('video/mp4') || MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2'))
    test.skip(!mp4, 'This browser cannot record MP4')
    await setDuration(page, 2)
    const { type } = await exportClip(page, info)
    expect(type).toBe('video/mp4')
  })
})
