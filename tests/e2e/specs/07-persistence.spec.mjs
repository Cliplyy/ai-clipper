// Areas: autosave and reopening projects (IndexedDB, browser-local).
import { test, expect, openVideo, showPanel, setDuration, setStart, state, storedRows, scan, acceptDialogs, media } from '../helpers.mjs'

async function edit(page) {
  await setStart(page, 7); await setDuration(page, 12)
  await page.evaluate(() => { crop.value = 25; crop.oninput() })
  await page.locator('#aspect').selectOption('square')
  await showPanel(page, 'layouts'); await page.locator('#scene').selectOption('inset'); await page.locator('#camCorner').selectOption('bl')
}

test.describe('autosave', () => {
  test('nothing is stored before the first manual save', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await edit(page)
    await page.waitForTimeout(1500)
    expect(await storedRows(page)).toEqual([])
  })

  test('first save stores the project, later edits autosave within ~1 s', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await page.locator('#store').click()
    await expect(page.locator('#store')).toHaveText('Saved ✓')
    let rows = await storedRows(page)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'project', name: 'gameplay.webm', start: 0, fileType: 'video/webm' })
    await page.evaluate(() => { crop.value = 70; crop.oninput() })
    await expect(page.locator('#store')).toHaveText('Save project')
    await expect.poll(async () => (await storedRows(page))[0].crop, { timeout: 3000 }).toBe(70)
    await expect(page.locator('#note')).toHaveText('Saved locally · Autosave on')
    rows = await storedRows(page)
    expect(rows).toHaveLength(1) // updated in place, not duplicated
  })

  test('leaving an unsaved project asks before discarding', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await page.locator('#plus').click()
    await page.locator('#close').click()
    await expect(page.locator('#exitPrompt')).toBeVisible()
    await page.locator('#discard').click()
    await expect(page).toHaveURL(/#projects$/)
    expect(await storedRows(page)).toEqual([])
  })

  test('"Save & leave" stores the project', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await page.locator('#plus').click()
    await page.locator('#close').click()
    await page.locator('#keep').click()
    await expect(page.locator('#cards article')).toHaveCount(1)
  })

  test('reloading right after an edit does not lose it', async ({ page }) => {
    test.fail(true, 'QA-05: edits in the 850 ms autosave window are lost when the tab closes. See docs/QA_REPORT.md')
    await openVideo(page, 'gameplay.webm')
    await page.locator('#store').click()
    await expect(page.locator('#store')).toHaveText('Saved ✓')
    await page.evaluate(() => { crop.value = 90; crop.oninput() })
    acceptDialogs(page) // accept the beforeunload prompt like a user who closes the tab
    await page.reload()
    const rows = await storedRows(page)
    expect(rows[0].crop, 'edit made <850 ms before closing the tab').toBe(90)
  })
})

test.describe('reopen', () => {
  test('a saved project reopens with every setting after a full reload', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await scan(page)
    await edit(page)
    await page.locator('#store').click()
    await expect(page.locator('#store')).toHaveText('Saved ✓')
    const saved = await state(page)
    const savedPicks = await page.locator('#choices button').count()
    await page.reload()
    await page.goto('/studio#projects')
    await expect(page.locator('#cards article')).toHaveCount(1)
    await expect(page.locator('#cards article')).toContainText('gameplay.webm')
    await page.locator('#cards').getByRole('button', { name: 'Open editor' }).click()
    await expect(page.locator('#note')).toContainText('Export runs in real time')
    expect(await state(page)).toEqual(saved)
    await expect(page.locator('#choices button')).toHaveCount(savedPicks)
    await expect(page.locator('#scanMsg')).toContainText('Saved highlights')
  })

  test('"Save cut" keeps a separate version in Saved cuts', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await setStart(page, 12); await setDuration(page, 5)
    await page.locator('#pin').click()
    await expect(page.locator('#note')).toHaveText('Saved to Saved cuts on this device.')
    const rows = await storedRows(page)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ cut: true, start: 12, length: '5', name: 'gameplay.webm · 0:12 – 0:17' })
    await page.goto('/studio#shortlist')
    await expect(page.locator('#cards article')).toHaveCount(1)
  })

  test('projects can be searched, renamed and deleted', async ({ page }) => {
    await openVideo(page, 'gameplay.webm'); await page.locator('#store').click(); await expect(page.locator('#store')).toHaveText('Saved ✓')
    await page.setInputFiles('#pick', media('portrait.webm')); await expect(page.locator('#filename')).toHaveText('portrait.webm')
    await page.locator('#store').click(); await expect(page.locator('#store')).toHaveText('Saved ✓')
    await page.locator('#close').click()
    await expect(page.locator('#cards article')).toHaveCount(2)
    await page.locator('#libSearch').fill('portrait')
    await expect(page.locator('#cards article')).toHaveCount(1)
    acceptDialogs(page, 'Ranked match')
    await page.locator('#cards').getByRole('button', { name: 'Rename' }).click()
    await expect(page.locator('#cards article')).toHaveCount(0) // filtered out by search now
    await page.locator('#libSearch').fill('')
    await expect(page.locator('#cards')).toContainText('Ranked match')
    await page.locator('#cards article', { hasText: 'Ranked match' }).getByRole('button', { name: 'Delete' }).click()
    await expect(page.locator('#cards article')).toHaveCount(1)
  })

  test('edit file (.json) round-trips with the original video', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await setStart(page, 9); await setDuration(page, 6)
    await showPanel(page, 'captions')
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#exportEdit').click()])
    const json = await download.path()
    await page.goto('/#dashboard')
    await page.setInputFiles('#editFile', json)
    await page.setInputFiles('#source', media('gameplay.webm'))
    await expect(page.locator('#note')).toContainText('Export runs in real time')
    const s = await state(page); expect(s.start).toBe(9); expect(s.length).toBe(6)
  })

  test('saving extra cuts does not duplicate the source video in storage', async ({ page }) => {
    test.fail(true, 'QA-04: every saved cut stores another full copy of the source video. See docs/QA_REPORT.md')
    // Every IndexedDB row stores `file`. If the browser does not deduplicate, each saved cut
    // costs another copy of the full recording (multi-GB for real gaming sessions).
    await openVideo(page, 'gameplay.mp4')
    await page.locator('#store').click(); await expect(page.locator('#store')).toHaveText('Saved ✓')
    const usage = () => page.evaluate(async () => (await navigator.storage.estimate()).usage)
    const before = await usage()
    for (let i = 0; i < 3; i++) { await setStart(page, i * 5); await page.locator('#pin').click(); await expect(page.locator('#note')).toHaveText('Saved to Saved cuts on this device.') }
    const growth = (await usage()) - before, size = (await storedRows(page))[0].fileSize
    test.info().annotations.push({ type: 'measurement', description: `3 saved cuts grew storage by ${(growth / 1e6).toFixed(2)} MB; source is ${(size / 1e6).toFixed(2)} MB` })
    expect(growth).toBeLessThan(size)
  })
})
