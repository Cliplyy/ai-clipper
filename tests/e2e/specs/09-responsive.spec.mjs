// Area: mobile and desktop layouts. Runs in the "responsive" project.
import { test, expect, openVideo, showPanel, scan, setDuration, exportClip, probe } from '../helpers.mjs'

const viewports = [
  ['desktop-1440', { width: 1440, height: 900 }],
  ['laptop-1280', { width: 1280, height: 720 }],
  ['tablet-768', { width: 768, height: 1024 }],
  ['phone-390', { width: 390, height: 844 }, true],
  ['phone-360', { width: 360, height: 640 }, true],
]
const inView = async (page, sel) => {
  const b = await page.locator(sel).boundingBox(), vp = page.viewportSize()
  return !!b && b.x >= -1 && b.x + b.width <= vp.width + 1 && b.width > 0 && b.height > 0
}

for (const [name, viewport, mobile] of viewports) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: !!mobile, isMobile: !!mobile, deviceScaleFactor: mobile ? 2 : 1 })

    test('editor fits without horizontal scrolling and core controls are reachable', async ({ page }, info) => {
      await openVideo(page, 'gameplay.webm')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      expect(overflow, 'horizontal page overflow (px)').toBeLessThanOrEqual(1)
      for (const sel of ['#save', '#preview', '#aspect', '#undo', '#redo', '#steps', '#playhead']) {
        await expect(page.locator(sel), sel).toBeVisible()
        expect(await inView(page, sel), `${sel} inside viewport width`).toBe(true)
      }
      const stage = await page.locator('#stage').boundingBox()
      expect(stage.height, 'preview height').toBeGreaterThan(110)
      await page.screenshot({ path: info.outputPath(`${name}-editor.png`) })
    })

    test('every tool panel opens and its controls are usable', async ({ page }, info) => {
      await openVideo(page, 'gameplay.webm')
      for (const [panel, control] of [['trim', '#seconds'], ['layouts', '#layoutCards'], ['captions', '#exportEdit']]) {
        await showPanel(page, panel)
        await page.locator(control).scrollIntoViewIfNeeded()
        await expect(page.locator(control), `${panel}: ${control}`).toBeVisible()
        expect(await inView(page, control), `${panel}: ${control} in viewport width`).toBe(true)
      }
      await showPanel(page, 'layouts'); await page.locator(`#layoutCards [data-scene=top]`).click()
      await page.screenshot({ path: info.outputPath(`${name}-layouts.png`) })
    })

    test('highlights can be found and tapped', async ({ page }) => {
      await openVideo(page, 'gameplay.webm')
      await scan(page)
      const first = page.locator('#choices button').first()
      await first.scrollIntoViewIfNeeded()
      if (mobile) await first.tap(); else await first.click()
      await expect(page.locator('#preview')).toHaveText('Pause')
    })

    test('touch targets are at least 24×24 px (WCAG 2.5.8)', async ({ page }, info) => {
      await openVideo(page, 'gameplay.webm')
      // A checkbox inside its <label> counts the label as the target (WCAG 2.5.8).
      const small = await page.evaluate(() => [...document.querySelectorAll('#modal button, #modal select, #modal input:not([type=hidden])')]
        .filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden')
        .map(e => { const r = (e.type === 'checkbox' && e.closest('label') || e).getBoundingClientRect(); return { id: e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height) } })
        .filter(r => r.w > 0 && (r.w < 24 || r.h < 24)))
      info.annotations.push({ type: 'measurement', description: JSON.stringify(small) })
      expect(small).toEqual([])
    })

    test('landing page fits the screen', async ({ page }, info) => {
      await page.goto('/')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      await page.screenshot({ path: info.outputPath(`${name}-landing.png`) })
    })
  })
}

test.describe('phone export', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('a phone-sized studio still exports 9:16', async ({ page }, info) => {
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 2)
    await page.locator('#save').scrollIntoViewIfNeeded()
    const p = probe((await exportClip(page, info, 'phone')).file)
    expect(p).toMatchObject({ width: 720, height: 1280 })
  })
})
