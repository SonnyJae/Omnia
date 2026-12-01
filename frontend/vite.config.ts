import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // /api 요청은 스프링부트(8080)로 전달 → 개발 중 CORS 설정 불필요
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  // npm run preview (빌드 결과물 + 서비스 워커 확인용)에서도 같은 프록시 사용
  preview: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
