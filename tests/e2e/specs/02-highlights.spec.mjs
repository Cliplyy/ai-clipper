// Area: highlight detection. Synthetic source: loud bursts at 12–13 s and 28–29 s, scene change at 20 s.
import { test, expect, openVideo, scan, picks } from '../helpers.mjs'

const covers = (list, t) => list.some(p => p.start <= t && t < p.end)

test.describe('highlights', () => {
  test('audio peaks find both loud moments', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    const list = await scan(page)
    await expect(page.locator('#scanMsg')).toContainText(/Audio peaks · \d found/)
    expect(list.length).toBeGreaterThanOrEqual(2)
    expect(covers(list, 12.5), JSON.stringify(list)).toBe(true)
    expect(covers(list, 28.5), JSON.stringify(list)).toBe(true)
    for (const p of list) { expect(p.end - p.start).toBeGreaterThanOrEqual(1); expect(p.end - p.start).toBeLessThanOrEqual(60) }
    // Non-overlapping suggestions
    const sorted = [...list].sort((a, b) => a.start - b.start)
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].start).toBeGreaterThanOrEqual(sorted[i - 1].end - 1e-6)
  })

  test('gaming mode anchors clips on the peak with the chosen build-up', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await page.locator('#genre').selectOption('gaming')
    await expect(page.locator('#gameTools')).toBeVisible()
    await page.locator('#lead').selectOption('6')
    const list = await scan(page, { genre: 'gaming' })
    const events = list.map(p => p.event).filter(e => e != null)
    expect(events.some(e => Math.abs(e - 12) <= 1), JSON.stringify(list)).toBe(true)
    expect(events.some(e => Math.abs(e - 28) <= 1), JSON.stringify(list)).toBe(true)
    for (const p of list.filter(p => p.event != null)) {
      expect(p.event - p.start).toBeGreaterThanOrEqual(0)
      expect(p.event - p.start).toBeLessThanOrEqual(6.5)
      expect(p.end).toBeGreaterThan(p.event) // payoff is inside the clip
    }
    await expect(page.locator('#choices')).toContainText('build-up')
  })

  test('scene-change mode finds the cut at 20 s without audio', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    const list = await scan(page, { mode: 'motion' })
    await expect(page.locator('#scanMsg')).toContainText('Scene changes')
    expect(covers(list, 20), JSON.stringify(list)).toBe(true)
  })

  test.describe('with transcript', () => {
    test.use({ whisper: { chunks: [{ timestamp: [2, 4], text: 'Watch this play.' }, { timestamp: [11.6, 13], text: 'No way, clutch!' }] } })
    test('spoken gaming reaction ranks as a highlight', async ({ page }) => {
      await openVideo(page, 'gameplay.webm')
      const list = await scan(page, { mode: 'english', genre: 'gaming' })
      await expect(page.locator('#scanMsg')).toContainText('Speech + audio')
      const reaction = list.find(p => p.reason.startsWith('Spoken reaction'))
      expect(reaction, JSON.stringify(list)).toBeTruthy()
      expect(reaction.start).toBeLessThanOrEqual(11.6)
      expect(reaction.end).toBeGreaterThanOrEqual(13)
    })
  })

  test('AI mode without the speech model falls back to sound peaks', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    const list = await scan(page, { mode: 'english' })
    await expect(page.locator('#scanMsg')).toContainText('No transcript available. Using sound peaks instead.')
    expect(list.length).toBeGreaterThan(0)
  })

  test('silent recording falls back to scene changes', async ({ page }) => {
    await openVideo(page, 'silent.webm')
    const list = await scan(page)
    await expect(page.locator('#scanMsg')).toContainText('Scene changes')
    expect(covers(list, 20) || list.length > 0).toBe(true)
  })

  test('analysis can be cancelled and restarted', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await page.locator('#mode').selectOption('motion')
    await page.locator('#scan').click()
    await expect(page.locator('#cancelScan')).toBeVisible()
    await page.locator('#cancelScan').click()
    await expect(page.locator('#scanMsg')).toHaveText('Analysis stopped.')
    await expect(page.locator('#scan')).toBeEnabled()
    const list = await scan(page, { mode: 'motion' })
    expect(list.length).toBeGreaterThan(0)
  })

  test('results are deterministic for the same input', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    const a = await scan(page), b = await scan(page)
    expect(b).toEqual(a)
  })

  test('choosing a suggestion moves the cut and previews it', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    const list = await scan(page)
    const target = list[1] ?? list[0]
    await page.locator('#choices button').nth(list.indexOf(target)).click()
    await expect(page.locator('#seek')).toHaveValue(String(target.start))
    await expect(page.locator('#len')).toHaveValue(String(Math.ceil(target.end - target.start)))
    await expect(page.locator('#preview')).toHaveText('Pause')
  })
})

test('gaming can pick a quieter local burst after an extremely loud one', async ({page}) => {
  await page.goto('/studio')
  const events = await page.evaluate(() => {
    const levels = Array(120).fill(.0002)
    levels[20] = 1
    levels[90] = .005
    return rankClips(levels,60,15,[],'gaming').map(p => p.event)
  })
  expect(events).toContain(10)
  expect(events).toContain(45)
})

test('gaming ignores steady noise and a sustained gain change', async ({page}) => {
  await page.goto('/studio')
  expect(await page.evaluate(() => rankClips([...Array(60).fill(.01), ...Array(60).fill(.2)],60,15,[],'gaming'))).toEqual([])
})

test('gaming labels a reaction supported by a nearby burst', async ({page}) => {
  await page.goto('/studio')
  const reason = await page.evaluate(() => {
    const levels = Array(60).fill(.001)
    levels[23] = .25
    return rankClips(levels,30,15,[{timestamp:[12,13],text:'No way!'}],'gaming')[0].reason
  })
  expect(reason).toContain('Spoken reaction + audio peak')
})
