// 앱 아이콘 PNG 생성 (외부 의존성 없음): node scripts/gen-icons.mjs
// 디자인: 초록 배경 + 흰색 링("O"mnia). public/favicon.svg 와 같은 모양.
import { deflateSync, crc32 } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
const BG = [0x3b, 0x6e, 0x5a]
const FG = [0xff, 0xff, 0xff]

/**
 * @param size 픽셀 크기
 * @param maskable true 면 배경을 꽉 채우고 링을 안전 영역(지름 80%) 안으로 줄인다
 */
function render(size, maskable) {
  const radius = maskable ? 0 : 0.22 // 배경 모서리 둥글기 (size 대비)
  const ringOuter = maskable ? 0.25 : 0.3
  const ringWidth = maskable ? 0.075 : 0.09
  const SS = 4 // 안티앨리어싱용 슈퍼샘플링

  const inBg = (x, y) => {
    if (radius === 0) return true
    const r = radius
    const cx = Math.min(Math.max(x, r), 1 - r)
    const cy = Math.min(Math.max(y, r), 1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
  }
  const inRing = (x, y) => {
    const d = Math.hypot(x - 0.5, y - 0.5)
    return d <= ringOuter && d >= ringOuter - ringWidth
  }

  const rows = []
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4) // 첫 바이트: 필터 타입 0
    for (let px = 0; px < size; px++) {
      let bg = 0, fg = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size
          const y = (py + (sy + 0.5) / SS) / size
          if (!inBg(x, y)) continue
          if (inRing(x, y)) fg++
          else bg++
        }
      }
      const n = SS * SS
      const a = (bg + fg) / n
      const t = bg + fg === 0 ? 0 : fg / (bg + fg)
      const o = 1 + px * 4
      for (let c = 0; c < 3; c++) row[o + c] = Math.round(BG[c] * (1 - t) + FG[c] * t)
      row[o + 3] = Math.round(a * 255)
    }
    rows.push(row)
  }
  return png(size, Buffer.concat(rows))
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function png(size, raw) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(OUT, { recursive: true })
const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true], // iOS 는 자체적으로 모서리를 깎으므로 꽉 찬 배경
]
for (const [name, size, maskable] of targets) {
  writeFileSync(join(OUT, name), render(size, maskable))
  console.log(`생성: public/icons/${name}`)
}
