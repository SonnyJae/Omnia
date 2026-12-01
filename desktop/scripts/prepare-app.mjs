// 프론트엔드를 빌드해서 desktop/app 으로 복사 (Electron 이 이 폴더를 띄운다)
import { execSync } from 'node:child_process'
import { cpSync, existsSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const frontend = join(root, '..', 'frontend')
const dist = join(frontend, 'dist')
const target = join(root, 'app')

if (!process.argv.includes('--skip-build')) {
  console.log('프론트엔드 빌드…')
  execSync('npm run build', { cwd: frontend, stdio: 'inherit' })
}
if (!existsSync(join(dist, 'index.html'))) {
  throw new Error('frontend/dist 가 없습니다. 먼저 프론트엔드를 빌드하세요.')
}
rmSync(target, { recursive: true, force: true })
cpSync(dist, target, { recursive: true })
// 데스크톱 앱에는 서비스 워커가 필요 없음 (main.tsx 에서도 등록하지 않음)
rmSync(join(target, 'sw.js'), { force: true })
console.log('복사 완료: frontend/dist → desktop/app')
