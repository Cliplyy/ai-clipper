// Area: facecam layouts. Source: magenta facecam in the top-left 25% × 25%, green gameplay elsewhere.
// Verifies exported pixels per layout, and that the preview (#mix canvas) shows the same thing.
import { test, expect, openVideo, showPanel, setDuration, setStart, exportClip, probe, pixel, colour, previewPixel, state } from '../helpers.mjs'

// Points avoid the moving-square band (source rows > 640).
// [scene, extra setup, [[x, y, expected colour] ...]] in 720×1280 output space.
const cases = [
  ['fill', { crop: 0 }, [[20, 20, 'magenta'], [360, 640, 'green']]],
  ['fill', { crop: 100 }, [[20, 20, 'green'], [700, 1000, 'green']]],
  ['fit', {}, [[360, 100, 'black'], [360, 640, 'green'], [360, 1200, 'black']]],
  ['top', {}, [[360, 190, 'magenta'], [360, 900, 'green']]],
  ['bottom', {}, [[360, 1090, 'magenta'], [360, 300, 'green']]],
  ['inset', { corner: 'tr' }, [[594, 78, 'magenta'], [100, 78, 'green'], [594, 300, 'green']]],
  ['inset', { corner: 'bl' }, [[126, 1200, 'magenta'], [600, 1000, 'green']]],
  ['top', { fullGame: true }, [[360, 190, 'magenta'], [360, 420, 'black'], [360, 830, 'green']]],
]

async function applyLayout(page, scene, { crop, corner, fullGame } = {}) {
  await showPanel(page, 'layouts')
  await page.locator('#scene').selectOption(scene)
  if (corner) await page.locator('#camCorner').selectOption(corner)
  if (fullGame) await page.locator('#fullGame').check()
  if (crop != null) await page.evaluate(c => { crop.value = c; crop.oninput() }, crop)
}

test.describe('facecam layouts', () => {
  for (const [scene, opts, points] of cases) {
    test(`${scene} ${JSON.stringify(opts)} — export pixels match the layout and the preview`, async ({ page }, info) => {
      await openVideo(page, 'gameplay.webm')
      await applyLayout(page, scene, opts)
      await setStart(page, 1); await setDuration(page, 2)
      const { file } = await exportClip(page, info, scene)
      expect(probe(file)).toMatchObject({ width: 720, height: 1280 })
      for (const [x, y, want] of points) {
        expect(colour(pixel(file, 0.5, x, y)), `export ${scene} @${x},${y}`).toBe(want)
        if (scene !== 'fill') // fill previews through <video object-fit>, not #mix
          expect(colour(await previewPixel(page, 1.8, x, y)), `preview ${scene} @${x},${y}`).toBe(want)
      }
    })
  }

  test('quick camera buttons and drawing a camera box update the layout', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await applyLayout(page, 'top')
    await expect(page.locator('#sourceMap')).toBeVisible()
    await page.locator('#camRight').click()
    expect((await state(page)).layout[1]).toEqual([0.75, 0, 0.25, 0.25])
    const box = await page.locator('#sourceMap').boundingBox()
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.8, { steps: 6 }); await page.mouse.up()
    const [x, y, w, h] = (await state(page)).layout[1]
    expect(x).toBeCloseTo(0.5, 1); expect(y).toBeCloseTo(0.5, 1); expect(w).toBeCloseTo(0.4, 1); expect(h).toBeCloseTo(0.3, 1)
  })

  test('camera size slider changes the strip height', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await applyLayout(page, 'top')
    await page.locator('#camSize').fill('45'); await page.locator('#camSize').dispatchEvent('change')
    await expect(page.locator('#sizeLabel')).toHaveText('45%')
    expect(colour(await previewPixel(page, 1, 360, 560))).toBe('magenta') // 45% of 1280 = 576
  })

  test('preset saves layout, format and crop and survives a reload', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await applyLayout(page, 'inset', { corner: 'bl', crop: 20 })
    await page.locator('#aspect').selectOption('square')
    await page.locator('#saveLayout').click()
    await expect(page.locator('#presetNote')).toHaveText('Preset saved on this device.')
    const saved = await state(page)
    await page.reload()
    await openVideo(page, 'gameplay.webm')
    expect((await state(page)).layout[0]).toBe('fill')
    await showPanel(page, 'layouts')
    await page.locator('#loadLayout').click()
    await expect(page.locator('#presetNote')).toHaveText('Preset applied. Check your camera selection.')
    const now = await state(page)
    expect(now.layout).toEqual(saved.layout); expect(now.aspect).toBe('square'); expect(now.crop).toBe(20)
  })

  test('applying a preset when none exists explains what to do', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await showPanel(page, 'layouts')
    await page.locator('#loadLayout').click()
    await expect(page.locator('#presetNote')).toHaveText('Save a preset first.')
  })

  test('a corrupted preset does not break the editor', async ({ page }) => {
    test.fail(true, 'QA-09: preset values are not validated; unknown format leaves the selector blank. See docs/QA_REPORT.md')
    await page.goto('/studio')
    await page.evaluate(() => localStorage.setItem('cliply-layout', JSON.stringify(['["inset",[0,0,0.25,0.25],30,"tr",false]', 'cinema', 'abc'])))
    await openVideo(page, 'gameplay.webm')
    await showPanel(page, 'layouts')
    await page.locator('#loadLayout').click()
    // Expected: unknown format is rejected and the editor keeps a valid output format.
    const s = await state(page)
    expect(['vertical', 'square', 'wide']).toContain(s.aspect)
    expect(Number.isFinite(s.crop)).toBe(true)
  })
})
