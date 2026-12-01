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
})
