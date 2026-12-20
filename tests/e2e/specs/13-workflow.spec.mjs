import { test, expect, openVideo, showPanel, storedRows } from '../helpers.mjs'

test('first run has three steps, remembers dismissal and can reopen', async ({ page }) => {
  await page.goto('/studio')
  await expect(page.locator('#firstRun li')).toHaveCount(3)
  await page.click('#hideGuide')
  await page.reload()
  await expect(page.locator('#firstRun')).toBeHidden()
  await page.click('#showGuide')
  await expect(page.locator('#firstRun')).toBeVisible()
  await page.click('a[href="#exports"]')
  await expect(page.locator('#guideArea')).toBeHidden()
})

test('export all renders the suggestions into Exports without changing the active cut', async ({ page }) => {
  await openVideo(page, 'gameplay.webm')
  const button = page.locator('#exportAll')
  await expect(button).toBeEnabled()
  await expect(button).toBeVisible()
  const initial = await page.evaluate(() => [seek.value, len.value, v.currentTime, dirty])
  const count = await page.locator('#choices button').count()
  expect(count).toBeGreaterThan(1)
  await button.click()
  await expect(page.locator('#viewBatch')).toBeVisible({timeout: 65000})
  const clips = (await storedRows(page)).filter(r => r.kind === 'clip')
  expect(clips).toHaveLength(count)
  expect(new Set(clips.map(c => c.name)).size).toBe(count)
  expect(clips.every(c => c.fileSize > 1000 && c.fileType.startsWith('video/'))).toBe(true)
  expect(await page.evaluate(() => [seek.value, len.value, v.currentTime, dirty])).toEqual(initial)
  await page.click('#viewBatch')
  await expect(page).toHaveURL(/#exports$/)
  await expect(page.locator('#cards article')).toHaveCount(count)
})

test('cancel stops the remaining suggestions and unlocks editing', async ({ page }) => {
  await openVideo(page, 'gameplay.webm')
  await page.click('#exportAll')
  await page.click('#abort')
  await expect(page.locator('#note')).toContainText('Cancelled')
  await expect(page.locator('#save')).toBeEnabled()
  await expect(page.locator('#exportAll')).toBeEnabled()
  expect((await storedRows(page)).filter(r => r.kind === 'clip')).toHaveLength(0)
})

test('a failed storage write stops the queue and leaves a downloadable video', async ({ page }) => {
  await openVideo(page, 'gameplay.webm')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(item, ...args) {
      if (item.kind === 'clip') throw new DOMException('Full', 'QuotaExceededError')
      return put.call(this, item, ...args)
    }
  })
  await page.click('#exportAll')
  await expect(page.locator('#result')).toHaveText('Download unsaved clip', {timeout: 45000})
  await expect(page.locator('#note')).toContainText('Local storage failed')
  await expect(page.locator('#save')).toBeEnabled()
})

test('camera suggestion detects a fixed corner, respects manual cropping and supports undo', async ({ page }) => {
  await openVideo(page, 'gameplay.webm')
  await showPanel(page, 'layouts')
  await page.click('[data-scene=top]')
  await page.click('#camRight')
  await expect(page.locator('#useCamera')).toBeVisible()
  expect(await page.evaluate(() => camera[0])).toBe(.75)
  await page.click('#useCamera')
  // A quarter of a 90px filmstrip frame is 22.5px. Either neighbouring pixel is valid.
  const [x,y,w,h] = await page.evaluate(() => camera)
  expect([x,y,w]).toEqual([0,0,.25])
  expect(Math.abs(h*90-22.5)).toBeLessThanOrEqual(.50001)
  await page.click('#undo')
  expect(await page.evaluate(() => camera[0])).toBe(.75)
  expect(await page.evaluate(() => {
    const blank = document.createElement('canvas')
    blank.width = 160
    blank.height = 90
    return cornerCandidate([blank,blank,blank])
  })).toBeNull()
})

test('an available face detector can suggest a camera away from a corner', async ({ page }) => {
  await page.addInitScript(() => {
    window.FaceDetector = class {
      async detect() { return [{boundingBox:{x:950,y:310,width:90,height:80}}] }
    }
  })
  await openVideo(page, 'gameplay.webm')
  await showPanel(page, 'layouts')
  await page.click('[data-scene=top]')
  await page.click('#useCamera')
  const [x,y,w,h] = await page.evaluate(() => camera)
  expect(x).toBeGreaterThan(.6)
  expect(y).toBeGreaterThan(.3)
  expect(x+w).toBeLessThanOrEqual(1)
  expect(y+h).toBeLessThanOrEqual(1)
})

test('cancelling during the second export keeps the first completed file', async ({ page }) => {
  await openVideo(page, 'gameplay.webm')
  await page.click('#exportAll')
  await expect(page.locator('#batchStatus')).toContainText('Clip 2 of', {timeout:45000})
  await page.click('#abort')
  await expect(page.locator('#note')).toContainText('Cancelled. 1 of')
  expect((await storedRows(page)).filter(r => r.kind === 'clip')).toHaveLength(1)
})
