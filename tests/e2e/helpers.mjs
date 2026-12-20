// Shared fixtures. Every test runs fully offline against the local server:
// - production Supabase / Railway are never contacted (requests are aborted),
// - mediabunny is served from node_modules,
// - Whisper (transformers.js) is replaced by a deterministic stub when a test asks for it.
import { test as base, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MEDIA } from './media.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
export const media = name => path.join(MEDIA, name)
const MEDIABUNNY = path.join(here, 'node_modules/mediabunny/dist/bundles/mediabunny.min.mjs')
const cors = { 'Access-Control-Allow-Origin': '*' }

/** Stub for transformers.js. `chunks` use timestamps relative to the audio handed to Whisper. */
export function whisperStub(chunks) {
  return `export const env={backends:{onnx:{wasm:{}}}};
export async function pipeline(){return async()=>{return {chunks:${JSON.stringify(chunks)}}}}`
}

export const test = base.extend({
  whisper: [null, { option: true }], // { chunks: [...] } or null = Whisper unavailable (download blocked)
  blockMediabunny: [false, { option: true }],
  external: [[], { option: true }],    // collects blocked external URLs for assertions
  page: async ({ page, context, whisper, external, blockMediabunny }, use) => {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
      const url = route.request().url()
      if (url.includes('cdn.jsdelivr.net/npm/mediabunny@') && !blockMediabunny)
        return route.fulfill({ path: MEDIABUNNY, contentType: 'text/javascript', headers: cors })
      if (url.includes('@huggingface/transformers') && whisper)
        return route.fulfill({ body: whisperStub(whisper.chunks), contentType: 'text/javascript', headers: cors })
      external.push(url)
      return route.abort('internetdisconnected')
    })
    page.on('dialog', d => d.dismiss().catch(() => {}))
    await use(page)
  },
})
export { expect }

export const READY = 'Export runs in real time'

/** Open /studio and load a local file through the real file picker. */
export async function openVideo(page, name, { waitReady = true } = {}) {
  if (!page.url().includes('/studio')) await page.goto('/studio')
  await page.setInputFiles('#pick', media(name))
  if (waitReady) await expect(page.locator('#note')).toContainText(READY)
}

/** Shows a studio panel in both desktop and compact layouts. */
export async function showPanel(page, id) {
  const button = page.locator(`#steps button[data-panel=${id}]`)
  if (await button.isVisible()) await button.click()
  else await page.evaluate(id => panel(id), id)
}

/** Sets the clip duration through the Trim panel. */
export async function setDuration(page, seconds) {
  await showPanel(page, 'trim')
  await page.locator('#seconds').fill(String(seconds))
  await page.locator('#seconds').dispatchEvent('change')
  await expect(page.locator('#len')).toHaveValue(String(seconds))
}

export async function setStart(page, seconds) {
  await page.evaluate(s => { const el = document.getElementById('seek'); el.value = s; el.oninput() }, seconds)
}

/** Records an export and writes the produced file to the test output folder. */
export async function exportClip(page, testInfo, label = 'export') {
  await watchNotes(page)
  const started = Date.now()
  await page.locator('#save').click()
  await expect(page.locator('#result')).toHaveAttribute('href', /^blob:/, { timeout: 120_000 })
  const elapsed = (Date.now() - started) / 1000
  const { data, type } = await page.evaluate(async () => {
    const blob = await (await fetch(document.getElementById('result').href)).blob()
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return { data: btoa(s), type: blob.type }
  })
  const file = testInfo.outputPath(`${label}.${type.split('/')[1] || 'bin'}`)
  fs.writeFileSync(file, Buffer.from(data, 'base64'))
  return { file, type, elapsed, notes: await notes(page) }
}

/** ffprobe summary of a media file. */
export function probe(file) {
  const json = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).toString())
  const video = json.streams.find(s => s.codec_type === 'video'), audio = json.streams.find(s => s.codec_type === 'audio')
  // MediaRecorder output may lack a duration header; measure packets instead.
  const pts = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', file]).toString()
    .split('\n').map(l => parseFloat(l)).filter(Number.isFinite)
  const decoded = pts.length ? Math.max(...pts) - Math.min(...pts) : 0
  const fps = decoded > 0 ? (pts.length - 1) / decoded : 0
  return { width: video?.width, height: video?.height, video: video?.codec_name, audio: audio?.codec_name, headerDuration: Number(json.format.duration), decoded, frames: pts.length, fps }
}

/** RGB of one source pixel at time t (seconds) in a media file. */
export function pixel(file, t, x, y) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `format=rgb24,crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  if (buf.length < 3) throw new Error(`no decodable video frame at ${t}s in ${path.basename(file)} (frozen or truncated video track?)`)
  return [...buf.subarray(0, 3)]
}

/** Rough colour classification that tolerates codec drift. */
export function colour([r, g, b]) {
  if (r > 150 && b > 150 && g < 110) return 'magenta'
  if (g > r + 40 && g > b + 40) return 'green'
  if (b > r + 60 && b > g + 30) return 'blue'
  if (r < 40 && g < 40 && b < 40) return 'black'
  if (r > 200 && g > 200 && b > 200) return 'white'
  return `rgb(${r},${g},${b})`
}

/** All IndexedDB rows without their blobs. Projects reference their video in the 'sources' store (db v2). */
export async function storedRows(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('cliply-studio')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const d = req.result, names = [...d.objectStoreNames]
      if (!names.length) { d.close(); return resolve([]) }
      const tx = d.transaction(names), out = {}
      for (const n of names) { const all = tx.objectStore(n).getAll(); all.onsuccess = () => out[n] = all.result }
      tx.oncomplete = () => {
        const files = new Map((out.sources || []).map(x => [x.id, x.file]))
        d.close()
        resolve((out.items || []).map(({ file, ...r }) => { const f = file || files.get(r.source); return { ...r, fileSize: f?.size, fileType: f?.type } }))
      }
    }
  }))
}

/** Records every text the status line (#note) shows, including ones replaced within milliseconds. */
export async function watchNotes(page) {
  await page.evaluate(() => {
    if (window.__notes) { window.__notes.length = 0; return }
    window.__notes = []
    const n = document.getElementById('note')
    new MutationObserver(() => window.__notes.push(n.textContent)).observe(n, { childList: true, characterData: true, subtree: true })
  })
}
export const notes = page => page.evaluate(() => window.__notes || [])

/** Starts highlight detection and waits until it has finished. */
export async function scan(page, { mode = '', genre = 'general' } = {}) {
  if (!(await page.locator('#scan').isVisible())) await showPanel(page, 'picker')
  await page.locator('#genre').selectOption(genre)
  await page.locator('#mode').selectOption(mode)
  await page.locator('#scan').click()
  await expect(page.locator('#cancelScan')).toBeHidden({ timeout: 120_000 })
  return picks(page)
}

/** Current highlight list as the studio holds it. */
export const picks = page => page.evaluate(() => (analysis?.list || []).map(({ start, end, event, reason, title }) => ({ start, end, event, reason, title })))

/** Studio edit state, read from the same globals the app saves. */
export const state = page => page.evaluate(() => ({
  start: +seek.value, length: +len.value, crop: +crop.value, aspect: document.getElementById('aspect').value,
  burn: document.getElementById('burn').checked, layout: JSON.parse(layoutState()),
}))

/** Pixel of the preview compositing canvas (#mix), sampled after the preview is painted at time t. */
export async function previewPixel(page, t, x, y) {
  return page.evaluate(async ([t, x, y]) => {
    v.pause(); v.currentTime = t
    await new Promise(r => v.addEventListener('seeked', r, { once: true }))
    paintLayout()
    const d = document.getElementById('mix').getContext('2d').getImageData(x, y, 1, 1).data
    return [d[0], d[1], d[2]]
  }, [t, x, y])
}

/** Selects an option and fires the change handler the app listens to. */
export async function choose(page, selector, value) {
  await page.locator(selector).selectOption(value)
}

/** Accept the next confirm()/prompt() instead of dismissing it. */
export function acceptDialogs(page, promptText) {
  page.removeAllListeners('dialog')
  page.on('dialog', d => d.accept(promptText).catch(() => {}))
}
