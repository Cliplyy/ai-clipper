// Customer-facing studio features added in the redesign (see docs/COMPETITOR_ANALYSIS.md).
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { test, expect, openVideo, showPanel, setDuration, setStart, exportClip, probe, state, storedRows, scan } from '../helpers.mjs'

/** Counts pixels by colour class in a rectangle of one exported frame. */
function region(file, t, x, y, w, h) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `format=rgb24,crop=${w}:${h}:${x}:${y}`, '-f', 'rawvideo', '-'])
  const counts = { yellow: 0, white: 0, dark: 0, green: 0 }
  for (let i = 0; i + 2 < buf.length; i += 3) {
    const [r, g, b] = [buf[i], buf[i + 1], buf[i + 2]]
    if (r > 200 && g > 180 && b < 120) counts.yellow++
    else if (r > 200 && g > 200 && b > 200) counts.white++
    else if (r < 45 && g < 45 && b < 45) counts.dark++
    else if (g > r + 40) counts.green++
  }
  return counts
}

test.describe('automatic analysis', () => {
  test('suggestions appear by themselves without moving the cut or dirtying the project', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await expect(page.locator('#choices button').first()).toBeVisible({ timeout: 15_000 })
    expect((await state(page)).start).toBe(0)
    await page.locator('#close').click()
    await expect(page.locator('#exitPrompt')).toBeHidden()
    await expect(page).toHaveURL(/#projects$/)
  })

  test('suggestions show a score badge', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await expect(page.locator('#choices .score').first()).toHaveText(/^\d+$|⚡/, { timeout: 15_000 })
  })
})

test.describe('layout cards', () => {
  test('cards mirror the active layout, including after undo', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await showPanel(page, 'layouts')
    await expect(page.locator('#layoutCards [aria-checked=true]')).toHaveAttribute('data-scene', 'fill')
    await page.locator('#layoutCards [data-scene=top]').click()
    await expect(page.locator('#layoutCards [aria-checked=true]')).toHaveAttribute('data-scene', 'top')
    await expect(page.locator('#sourceMap')).toBeVisible()
    await page.locator('#undo').click()
    await expect(page.locator('#layoutCards [aria-checked=true]')).toHaveAttribute('data-scene', 'fill')
  })
})

test.describe('caption styles', () => {
  test.use({ whisper: { chunks: [{ timestamp: [1, 5], text: 'One two three four' }] } })

  async function exportStyle(page, info, style) {
    await showPanel(page, 'captions')
    await page.locator('#capStyle').selectOption(style)
    return (await exportClip(page, info, style)).file
  }

  test('each style renders as intended in the export', async ({ page }, info) => {
    await openVideo(page, 'gameplay.webm')
    await scan(page, { mode: 'english' })
    await setStart(page, 1); await setDuration(page, 4)
    // caption band: box ends at 74 % of 1280 = 947 px
    const band = f => region(f, 0.3, 40, 870, 640, 70)
    const box = band(await exportStyle(page, info, 'box'))
    const outline = band(await exportStyle(page, info, 'outline'))
    const karaoke = band(await exportStyle(page, info, 'karaoke'))
    info.annotations.push({ type: 'measurement', description: JSON.stringify({ box, outline, karaoke }) })
    expect(box.dark, 'box has a dark background').toBeGreaterThan(box.green)
    expect(outline.green, 'outline has no box').toBeGreaterThan(outline.dark)
    expect(outline.white).toBeGreaterThan(200)
    expect(karaoke.yellow, 'active word is highlighted').toBeGreaterThan(100)
    expect(outline.yellow).toBe(0)
  })

  test('preview font scales with the stage like the export', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await scan(page, { mode: 'english' })
    for (const aspect of ['vertical', 'square', 'wide']) {
      await page.locator('#aspect').selectOption(aspect)
      const r = await page.evaluate(() => {
        const [W, H] = dimensions(), k = Math.min(W, H) / 720
        return { preview: parseFloat(document.getElementById('sub').style.fontSize) / document.getElementById('stage').clientHeight, export: CAPTION_SIZE * k / H }
      })
      expect(r.preview, aspect).toBeCloseTo(r.export, 3)
    }
  })

  test('style is saved with the project, undoable and part of the preset', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await scan(page, { mode: 'english' })
    await showPanel(page, 'captions')
    await page.locator('#capStyle').selectOption('karaoke')
    await page.locator('#undo').click()
    await expect(page.locator('#capStyle')).toHaveValue('box')
    await page.locator('#redo').click()
    await expect(page.locator('#capStyle')).toHaveValue('karaoke')
    await page.locator('#store').click(); await expect(page.locator('#store')).toHaveText('Saved ✓')
    expect((await storedRows(page))[0].capStyle).toBe('karaoke')
    await showPanel(page, 'layouts'); await page.locator('#saveLayout').click()
    await showPanel(page, 'captions'); await page.locator('#capStyle').selectOption('clean')
    await showPanel(page, 'layouts'); await page.locator('#loadLayout').click()
    await expect(page.locator('#capStyle')).toHaveValue('karaoke')
  })
})

test.describe('safe zones and quality', () => {
  test('safe-zone guide shows only on 9:16 and never in the export', async ({ page }, info) => {
    await openVideo(page, 'gameplay.webm')
    await showPanel(page, 'layouts')
    await page.locator('#safeZones').check()
    await expect(page.locator('#safe')).toBeVisible()
    await page.locator('#aspect').selectOption('square')
    await expect(page.locator('#safe')).toBeHidden()
    await page.locator('#aspect').selectOption('vertical')
    await setDuration(page, 2)
    const f = (await exportClip(page, info)).file
    expect(region(f, 0.5, 40, 1000, 20, 20).white).toBe(0) // no dashed guide burned in
  })

  for (const [aspect, w, h] of [['vertical', 1080, 1920], ['square', 1080, 1080], ['wide', 1920, 1080]]) {
    test(`1080p export ${aspect} is ${w}×${h}`, async ({ page }, info) => {
      await openVideo(page, 'gameplay.webm')
      await page.locator('#aspect').selectOption(aspect)
      await page.locator('#quality').selectOption('1.5')
      await setDuration(page, 2)
      const p = probe((await exportClip(page, info, `hd-${aspect}`)).file)
      info.annotations.push({ type: 'measurement', description: `${p.width}x${p.height} ${p.fps.toFixed(1)} fps` })
      expect(p).toMatchObject({ width: w, height: h })
      expect(p.audio).toBeTruthy()
    })
  }
})

test.describe('one workspace', () => {
  test('old dashboard links open the studio workspace', async ({ page }) => {
    await page.goto('/#dashboard')
    await expect(page).toHaveURL(/\/studio#projects$/)
    await expect(page.locator('#libTitle')).toHaveText('Projects')
  })

  test('landing page sends people to the studio and has no test-build wording', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('body')).not.toContainText(/test build/i)
    await expect(page.locator('#dash')).toHaveAttribute('href', '/studio')
    for (const id of ['#features', '#how', '#faq']) await expect(page.locator(id)).toBeVisible()
    await page.locator('#dash').click()
    await expect(page).toHaveURL(/\/studio$/)
    for (const id of ['#features', '#how', '#faq', 'main']) await expect(page.locator(id)).toBeHidden()
  })

  test('account and edit import are reachable inside the studio', async ({ page }) => {
    await page.goto('/studio')
    await page.locator('#railAccount').click()
    await expect(page.locator('#account')).toBeVisible()
    await expect(page.locator('#message')).toHaveText('Accounts are unavailable right now. Local editing still works.')
    await page.locator('#account').getByRole('button', { name: 'Close' }).click()
    const chooser = page.waitForEvent('filechooser')
    await page.locator('#importEdit').click()
    expect((await chooser).isMultiple()).toBe(false)
  })
})
