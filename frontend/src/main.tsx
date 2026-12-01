import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isDesktop } from './lib/platform'
import { initTheme } from './lib/theme'

initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 서비스 워커는 웹 빌드 결과물에서만 등록
// - 개발 서버: 캐시 때문에 수정 사항이 안 보이는 문제 방지
// - 데스크톱 앱: 앱 파일이 이미 기기에 설치돼 있어 필요 없음
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isDesktop) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('서비스 워커 등록 실패', e))
  })
}
