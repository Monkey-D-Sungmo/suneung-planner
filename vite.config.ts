import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // 기본 화면 파일은 약 520kB(압축하면 약 150kB)로, 이 앱 크기에는 괜찮은 수준이라 경고 기준만 올림
    chunkSizeWarningLimit: 600,
  },
})
