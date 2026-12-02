import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions } from 'vite'

/**
 * /api → 스프링부트(8080). 브라우저가 붙이는 Origin(localhost:5173)은 서버 CORS 허용 목록에 없어 403 이 나므로 떼고 보낸다
 * (프록시를 거치면 같은 주소 요청이라 CORS 가 필요 없음)
 */
const api: ProxyOptions = {
  target: 'http://localhost:8080',
  configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin')),
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': api },
  },
  // npm run preview (빌드 결과물 + 서비스 워커 확인용)에서도 같은 프록시 사용
  preview: {
    proxy: { '/api': api },
  },
})
