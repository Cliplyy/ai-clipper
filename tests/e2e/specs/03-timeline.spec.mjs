// Area: timeline and trimming.
import { test, expect, openVideo, showPanel, setDuration, setStart, state } from '../helpers.mjs'

test.describe('timeline and trim', () => {
  test.beforeEach(async ({ page }) => { await openVideo(page, 'gameplay.webm'); await showPanel(page, 'trim') })

  test('duration field resizes the selection', async ({ page }) => {
    await setDuration(page, 8)
    await expect(page.locator('#lengthText')).toHaveText('8 sec')
    const w = await page.locator('#selection').evaluate(e => parseFloat(e.style.width))
    expect(w).toBeCloseTo(100 * 8 / 40, 1)
    await expect(page.locator('#time')).toHaveText('0:00 → 0:08')
  })

  for (const bad of ['0', '61', '2.5']) {
    test(`rejects invalid duration ${bad}`, async ({ page }) => {
      await setDuration(page, 10)
      await page.locator('#seconds').fill(bad)
      await page.locator('#seconds').dispatchEvent('change')
      await expect(page.locator('#note')).toHaveText('Set the end 1–60 seconds after the clip starts.')
      await expect(page.locator('#len')).toHaveValue('10')
    })
  }

  test('±1 s nudges the start and clamps at zero', async ({ page }) => {
    await page.locator('#plus').click(); await page.locator('#plus').click()
    expect((await state(page)).start).toBe(2)
    for (let i = 0; i < 4; i++) await page.locator('#minus').click()
    expect((await state(page)).start).toBe(0)
  })

  test('"Set start here" and "Set end here" use the playhead', async ({ page }) => {
    await page.evaluate(async () => { v.currentTime = 10; await new Promise(r => v.addEventListener('seeked', r, { once: true })) })
    await page.locator('#cursor').click()
    expect((await state(page)).start).toBeCloseTo(10, 1)
    await page.evaluate(async () => { v.currentTime = 17.4; await new Promise(r => v.addEventListener('seeked', r, { once: true })) })
    await page.locator('#markEnd').click()
    expect((await state(page)).length).toBe(7)
  })

  test('"Set end here" before the start is rejected', async ({ page }) => {
    await setStart(page, 10)
    await page.evaluate(async () => { v.currentTime = 5; await new Promise(r => v.addEventListener('seeked', r, { once: true })) })
    await page.locator('#markEnd').click()
    await expect(page.locator('#note')).toHaveText('Set the end 1–60 seconds after the clip starts.')
  })

  test('dragging the grips trims both ends', async ({ page }) => {
    await setStart(page, 10); await setDuration(page, 10)
    const track = await page.locator('#track').boundingBox()
    const perSecond = track.width / 40
    const right = await page.locator('#rightGrip').boundingBox()
    await page.mouse.move(right.x + right.width / 2, right.y + right.height / 2); await page.mouse.down()
    await page.mouse.move(right.x + right.width / 2 + 5 * perSecond, right.y + right.height / 2, { steps: 5 }); await page.mouse.up()
    let s = await state(page)
    expect(s.start).toBe(10); expect(s.length).toBe(15)
    const left = await page.locator('#leftGrip').boundingBox()
    await page.mouse.move(left.x + left.width / 2, left.y + left.height / 2); await page.mouse.down()
    await page.mouse.move(left.x + left.width / 2 + 3 * perSecond, left.y + left.height / 2, { steps: 5 }); await page.mouse.up()
    s = await state(page)
    expect(s.start).toBe(13); expect(s.length).toBe(12)
  })

  test('grips are keyboard accessible', async ({ page }) => {
    await setStart(page, 10); await setDuration(page, 10)
    await page.locator('#rightGrip').focus(); await page.keyboard.press('ArrowRight')
    expect((await state(page)).length).toBe(11)
    await page.locator('#leftGrip').focus(); await page.keyboard.press('ArrowLeft')
    const s = await state(page); expect(s.start).toBe(9); expect(s.length).toBe(12)
  })

  test('cut cannot run past the end of the video', async ({ page }) => {
    await setDuration(page, 15); await setStart(page, 39.8)
    expect((await state(page)).start).toBeLessThanOrEqual(39.8)
    await expect(page.locator('#lengthText')).toHaveText(/^0\.\d sec$/)
    await expect(page.locator('#time')).toHaveText('0:39 → 0:40')
  })

  test('zoom expands the track around the cut and back', async ({ page }) => {
    await setStart(page, 20); await setDuration(page, 5)
    const before = (await page.locator('#track').boundingBox()).width
    await page.locator('#zoom').click()
    await expect(page.locator('#zoom')).toHaveAttribute('aria-pressed', 'true')
    expect((await page.locator('#track').boundingBox()).width).toBeGreaterThan(before * 2)
    await page.locator('#zoom').click()
    expect((await page.locator('#track').boundingBox()).width).toBeCloseTo(before, 0)
  })

  test('preview plays exactly the cut and stops', async ({ page }) => {
    await setStart(page, 5); await setDuration(page, 2)
    await page.locator('#preview').click()
    await expect(page.locator('#preview')).toHaveText('Pause')
    await expect(page.locator('#preview')).toHaveText('Preview', { timeout: 10_000 })
    const t = await page.evaluate(() => v.currentTime)
    expect(t).toBeGreaterThanOrEqual(6.9); expect(t).toBeLessThan(7.5)
  })

  test('playhead scrubs the video without moving the cut', async ({ page }) => {
    await setStart(page, 4)
    await page.locator('#playhead').evaluate(e => { e.value = 25; e.dispatchEvent(new Event('input')) })
    await expect.poll(() => page.evaluate(() => Math.round(v.currentTime))).toBe(25)
    expect((await state(page)).start).toBe(4)
  })
})
