// Global setup: generates deterministic synthetic recordings with FFmpeg.
// Media are cached in tests/e2e/.media (gitignored). Never commit real recordings.
//
// gameplay.*  40 s, 1280x720. Green "game" area, turns blue at 20 s (scene change).
//             White square moving along the bottom band (90–98% height).
//             Magenta "facecam" in the top-left 320x180 (25% x 25%).
//             Quiet noise with loud bursts at 12–13 s and 28–29 s (audio highlights).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const MEDIA = path.join(path.dirname(fileURLToPath(import.meta.url)), '.media')
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' })

// A white 60 px square sweeps across the band at 90–98% height so frames always change
// (real gameplay moves; static frames let encoders drop output). Tests never sample that band.
const gameVideo = (d, size = '1280x720') =>
  `color=c=0x1f7a1f:s=${size}:r=30:d=${d},drawbox=x=0:y=0:w=iw:h=ih:color=0x2040c0:t=fill:enable='gte(t,20)',drawbox=x=0:y=0:w=iw/4:h=ih/4:color=magenta:t=fill[g];color=c=white:s=60x60:r=30:d=${d}[sq];[g][sq]overlay=x='mod(t*400,W)':y='H*0.9',format=yuv420p`
const bursts = (d, times) =>
  `anoisesrc=a=0.9:d=${d}:r=48000,volume='if(${times.map(t => `between(t,${t},${t + 1})`).join('+')},1,0.02)':eval=frame`

const jobs = {
  'gameplay.webm': f => ff('-f', 'lavfi', '-i', gameVideo(40), '-f', 'lavfi', '-i', bursts(40, [12, 28]), '-shortest', '-c:v', 'libvpx', '-b:v', '600k', '-deadline', 'realtime', '-c:a', 'libopus', '-b:a', '48k', f),
  'gameplay.mp4': f => ff('-f', 'lavfi', '-i', gameVideo(40), '-f', 'lavfi', '-i', bursts(40, [12, 28]), '-shortest', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', f),
  'silent.webm': f => ff('-f', 'lavfi', '-i', gameVideo(20), '-c:v', 'libvpx', '-b:v', '400k', '-deadline', 'realtime', '-an', f),
  'portrait.webm': f => ff('-f', 'lavfi', '-i', gameVideo(10, '720x1280'), '-f', 'lavfi', '-i', bursts(10, [4]), '-shortest', '-c:v', 'libvpx', '-b:v', '400k', '-deadline', 'realtime', '-c:a', 'libopus', f),
  'tiny.webm': f => ff('-f', 'lavfi', '-i', 'color=c=red:s=320x180:r=30:d=0.6', '-f', 'lavfi', '-i', 'sine=d=0.6', '-shortest', '-c:v', 'libvpx', '-c:a', 'libopus', f),
  // 21:05 — above the 1200 s threshold that switches to the one-minute section scanner.
  'long.webm': f => ff('-f', 'lavfi', '-i', 'color=c=0x1f7a1f:s=160x90:r=1:d=1265', '-f', 'lavfi', '-i', bursts(1265, [300, 1150]).replace('r=48000', 'r=16000'),
    '-shortest', '-c:v', 'libvpx', '-b:v', '20k', '-deadline', 'realtime', '-c:a', 'libopus', '-ac', '1', '-b:a', '16k', f),
  'corrupt.mp4': f => fs.writeFileSync(f, Buffer.concat([Buffer.from('000000186674797069736f6d', 'hex'), Buffer.alloc(200_000, 7)])),
  'notes.txt': f => fs.writeFileSync(f, 'not a video'),
}

export default async function setup() {
  fs.mkdirSync(MEDIA, { recursive: true })
  for (const [name, make] of Object.entries(jobs)) {
    const file = path.join(MEDIA, name)
    if (!fs.existsSync(file)) { console.log('[media] generating', name); make(file) }
  }
}
