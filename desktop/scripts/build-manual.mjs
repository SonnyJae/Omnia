// 사용 설명서(manual/manual.html)의 그림을 파일 안에 넣어, 설치 파일 옆(release/)에 HTML 한 개로 만든다
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const html = readFileSync(join(root, 'manual', 'manual.html'), 'utf8')
  .replace(/src="(img\/[^"]+\.png)"/g, (_, src) => `src="data:image/png;base64,${readFileSync(join(root, 'manual', src)).toString('base64')}"`)
mkdirSync(join(root, 'release'), { recursive: true })
writeFileSync(join(root, 'release', 'Omnia-Manual.html'), html)
console.log('사용 설명서: desktop/release/Omnia-Manual.html')
