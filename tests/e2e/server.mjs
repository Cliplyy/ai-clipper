// Minimal static server for the studio. Mirrors vercel.json: serves the repo
// root and rewrites /studio to index.html. Never talks to production.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const port = Number(process.env.PORT || 4173)
const types = { '.html': 'text/html; charset=utf-8', '.webm': 'video/webm', '.mp4': 'video/mp4', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' }
// Only the files Vercel actually ships (vercel.json buildCommand copies these into dist).
const shipped = new Set(['/index.html', '/demo.webm'])

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (p === '/' || p === '/studio' || p === '/studio/') p = '/index.html'
  if (!shipped.has(p)) { res.writeHead(404); return res.end('not found') }
  const file = path.join(root, p)
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404); return res.end('not found') }
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range)
    const type = types[path.extname(file)] || 'application/octet-stream'
    if (range) {
      const start = range[1] ? +range[1] : 0, end = range[2] ? +range[2] : st.size - 1
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 })
      return fs.createReadStream(file, { start, end }).pipe(res)
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' })
    fs.createReadStream(file).pipe(res)
  })
}).listen(port, '127.0.0.1', () => console.log(`cliply test server on http://127.0.0.1:${port}`))
