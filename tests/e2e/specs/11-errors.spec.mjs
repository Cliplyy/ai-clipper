// Area: error handling and resilience.
import fs from 'node:fs'
import { test, expect, openVideo, media, setDuration, exportClip, probe, READY } from '../helpers.mjs'

test.describe('error handling', () => {
  for (const name of ['notes.txt', 'corrupt.mp4']) {
    test(`unreadable file ${name} shows a clear message and blocks export`, async ({ page }) => {
      await openVideo(page, name, { waitReady: false })
      await expect(page.locator('#note')).toHaveText('Cannot read this video. Try an H.264 MP4.')
      await expect(page.locator('#scanMsg')).toHaveText('Unsupported source')
      for (const id of ['#save', '#preview', '#scan']) await expect(page.locator(id)).toBeDisabled()
      await expect(page.locator('#close')).toBeEnabled() // user can get out again
    })
  }

  test('very short video (0.6 s) can still be exported', async ({ page }, info) => {
    await openVideo(page, 'tiny.webm')
    await expect(page.locator('#lengthText')).toHaveText('0.6 sec')
    const p = probe((await exportClip(page, info, 'tiny')).file)
    expect(p.headerDuration).toBeLessThan(1.5)
  })

  test('demo download failure is explained', async ({ page }) => {
    await page.route('**/demo.webm', r => r.fulfill({ status: 404, body: '' }))
    await page.goto('/studio')
    await page.locator('#importBox').getByRole('button', { name: 'Try demo' }).click()
    await expect(page.locator('#welcomeStatus')).toHaveText('Demo unavailable. Choose your own video or try again.')
  })

  test.describe('storage blocked (private mode, quota, policy)', () => {
    test.beforeEach(async ({ page }) => page.addInitScript(() => { IDBFactory.prototype.open = function () { throw new DOMException('blocked', 'SecurityError') } }))
    test('library and save explain the problem; editing still works', async ({ page }, info) => {
      await page.goto('/studio')
      await expect(page.locator('#libStatus')).toHaveText('This browser blocked storage. You can still edit and download.')
      await openVideo(page, 'gameplay.webm')
      await page.locator('#store').click()
      await expect(page.locator('#note')).toHaveText('Storage full or unavailable. Download your clip before leaving.')
      await setDuration(page, 2)
      await page.locator('#save').click()
      await expect(page.locator('#result')).toHaveAttribute('href', /^blob:/, { timeout: 30_000 })
      await expect(page.locator('#note')).toHaveText('Could not save locally. Download your file now.')
    })
  })

  test('account service unavailable does not block local editing', async ({ page }) => {
    await page.goto('/studio')
    await expect(page.locator('#notice')).toHaveText('Accounts unavailable. Local editing still works.')
    await openVideo(page, 'gameplay.webm')
  })

  test('export works without HTMLMediaElement.captureStream (Safari/Firefox path, QA-01)', async ({ page }, info) => {
    // Safari has no HTMLMediaElement.captureStream; Firefox only has mozCaptureStream. Audio must come via Web Audio.
    // Force the real-time recorder (no WebCodecs encoder) so the Web Audio fallback is what gets tested.
    await page.addInitScript(() => { delete HTMLMediaElement.prototype.captureStream; delete window.VideoEncoder })
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 2)
    const p = probe((await exportClip(page, info, 'no-capture-stream')).file)
    expect(p).toMatchObject({ width: 720, height: 1280 })
    expect(p.audio, 'audio routed through Web Audio').toBeTruthy()
    // Preview audio keeps playing through the Web Audio graph afterwards.
    expect(await page.evaluate(() => audioGraph?.ctx.state)).toBe('running')
  })

  test('without MediaRecorder the fast encoder still exports', async ({ page }, info) => {
    await page.addInitScript(() => { delete window.MediaRecorder })
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 2)
    const p = probe((await exportClip(page, info, 'no-recorder')).file)
    expect(p).toMatchObject({ width: 720, height: 1280, video: 'h264' })
  })

  test('browsers with neither encoder nor recorder get a clear message', async ({ page }) => {
    await page.addInitScript(() => { delete window.MediaRecorder; delete window.VideoEncoder })
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 2)
    await page.locator('#save').click()
    await expect(page.locator('#note')).toHaveText('Unable to record. Try an H.264 MP4 in a recent version of Chrome or Edge.')
    await expect(page.locator('#save')).toBeEnabled()
  })

  test('invalid edit file is rejected', async ({ page }, info) => {
    const messages = []; page.removeAllListeners('dialog'); page.on('dialog', d => { messages.push(d.message()); d.dismiss() })
    const bad = info.outputPath('bad.json'); fs.writeFileSync(bad, '{"title":1}')
    await page.goto('/studio')
    await page.setInputFiles('#editFile', bad)
    await expect.poll(() => messages).toEqual(['Invalid Cliply edit.'])
    const notJson = info.outputPath('x.json'); fs.writeFileSync(notJson, 'nope')
    await page.setInputFiles('#editFile', notJson)
    await expect.poll(() => messages.at(-1)).toBe('Choose a Cliply edit file.')
  })

  test('edit file with the wrong video is rejected', async ({ page }, info) => {
    const messages = []; page.removeAllListeners('dialog'); page.on('dialog', d => { messages.push(d.message()); d.dismiss() })
    const edit = info.outputPath('edit.json')
    fs.writeFileSync(edit, JSON.stringify({ title: 'x', seconds: 1, duration: 5, bytes: 123, crop: 50, highlights: [] }))
    await page.goto('/studio')
    await page.setInputFiles('#editFile', edit)
    await page.setInputFiles('#source', media('gameplay.webm'))
    await expect.poll(() => messages).toEqual(['The size does not match. Please load the edit again with the original video.'])
  })

  test('file names are shown as text, not HTML', async ({ page }) => {
    await page.goto('/studio')
    await page.setInputFiles('#pick', { name: '<img src=x onerror="window.__xss=1">.webm', mimeType: 'video/webm', buffer: fs.readFileSync(media('gameplay.webm')) })
    await expect(page.locator('#note')).toContainText(READY)
    await page.locator('#store').click(); await page.locator('#close').click()
    await expect(page.locator('#cards article')).toHaveCount(1)
    expect(await page.evaluate(() => window.__xss)).toBeUndefined()
  })

  test('navigating away during export is blocked', async ({ page }) => {
    await openVideo(page, 'gameplay.webm')
    await setDuration(page, 5)
    await page.locator('#save').click()
    await expect(page.locator('#note')).toContainText('Exporting')
    await page.evaluate(() => history.back())
    await page.waitForTimeout(500)
    await expect(page.locator('#editor')).toBeVisible()
    await expect(page.locator('#result')).toHaveAttribute('href', /^blob:/, { timeout: 30_000 })
  })

  test('a broken Whisper result does not leave analysis hanging', async ({ page }) => {
    await page.context().route(/transformers\.min\.js/, r => r.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'export const env={backends:{onnx:{wasm:{}}}};export async function pipeline(){return async()=>({chunks:{}})}' }))
    await openVideo(page, 'gameplay.webm')
    await page.locator('#mode').selectOption('english')
    await page.locator('#scan').click()
    await expect(page.locator('#cancelScan')).toBeHidden({ timeout: 15_000 })
  })
})
