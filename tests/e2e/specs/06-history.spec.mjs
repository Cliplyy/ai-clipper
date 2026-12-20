// Area: undo / redo.
import { test, expect, openVideo, showPanel, setDuration, state, scan } from '../helpers.mjs'

test.describe('undo and redo', () => {
  test.beforeEach(async ({ page }) => openVideo(page, 'gameplay.webm'))

  test('undo walks back trim, crop, format and layout in order; redo replays', async ({ page }) => {
    const initial = await state(page)
    await expect(page.locator('#undo')).toBeDisabled()
    await setDuration(page, 9)
    await page.locator('#plus').click()
    await page.evaluate(() => { crop.value = 10; crop.oninput() })
    await page.locator('#aspect').selectOption('square')
    await showPanel(page, 'layouts'); await page.locator('#scene').selectOption('top')
    const final = await state(page)
    const seen = []
    while (await page.locator('#undo').isEnabled()) { await page.locator('#undo').click(); seen.push(await state(page)) }
    expect(seen.at(-1)).toEqual(initial)
    expect(seen[0].layout[0]).toBe('fill'); expect(seen[0].aspect).toBe('square')
    while (await page.locator('#redo').isEnabled()) await page.locator('#redo').click()
    expect(await state(page)).toEqual(final)
  })

  test('keyboard shortcuts Ctrl+Z and Ctrl+Shift+Z', async ({ page }) => {
    await page.evaluate(() => { crop.value = 80; crop.oninput() })
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Control+z')
    expect((await state(page)).crop).toBe(50)
    await page.keyboard.press('Control+Shift+z')
    expect((await state(page)).crop).toBe(80)
  })

  test('a new edit after undo clears redo', async ({ page }) => {
    await page.locator('#plus').click()
    await page.locator('#undo').click()
    await expect(page.locator('#redo')).toBeEnabled()
    await page.evaluate(() => { crop.value = 30; crop.oninput() })
    await expect(page.locator('#redo')).toBeDisabled()
  })

  test('caption export toggle is undoable', async ({ page }) => {
    await showPanel(page, 'captions')
    await page.evaluate(() => { const b = document.getElementById('burn'); b.checked = false; b.dispatchEvent(new Event('change')) })
    await page.locator('#undo').click()
    expect((await state(page)).burn).toBe(true)
  })

  test('picking a highlight can be undone', async ({ page }) => {
    const list = await scan(page)
    const before = await state(page)
    await page.locator('#choices button').nth(1).click()
    await page.locator('#preview').click() // pause
    expect((await state(page)).start).toBe(list[1].start)
    await page.locator('#undo').click()
    expect((await state(page)).start).toBe(before.start)
  })

  test('history resets when another video is opened', async ({ page }) => {
    await page.locator('#plus').click()
    await expect(page.locator('#undo')).toBeEnabled()
    await page.setInputFiles('#pick', (await import('../helpers.mjs')).media('portrait.webm'))
    await expect(page.locator('#filename')).toHaveText('portrait.webm')
    await expect(page.locator('#undo')).toBeDisabled()
  })
})

test.describe('undo coverage gaps', () => {
  test.use({ whisper: { chunks: [{ timestamp: [2, 4], text: 'Original text' }] } })
  test('caption text edits can be undone', async ({ page }) => {
    test.fail(true, 'QA-08: caption text edits are outside undo/redo. See docs/QA_REPORT.md')
    await openVideo(page, 'gameplay.webm')
    await scan(page, { mode: 'english' })
    await showPanel(page, 'captions')
    await page.locator('#lines textarea').first().fill('Typo here')
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    if (await page.locator('#undo').isEnabled()) await page.locator('#undo').click()
    await expect(page.locator('#lines textarea').first()).toHaveValue('Original text')
  })
})
