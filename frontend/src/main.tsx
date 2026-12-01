import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isDesktop, isNative } from './lib/platform'
import { initTheme } from './lib/theme'

initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 서비스 워커는 웹 빌드 결과물에서만 등록
// - 개발 서버: 캐시 때문에 수정 사항이 안 보이는 문제 방지
// - 데스크톱·모바일 앱: 앱 파일이 이미 기기에 설치돼 있어 필요 없음
// BASE_URL: 하위 경로 배포(GitHub Pages '/Omnia/')면 그 경로, 아니면 '/'
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isDesktop && !isNative) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((e) => console.warn('서비스 워커 등록 실패', e))
  })
}
