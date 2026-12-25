import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** 빌드할 때마다 새 번호. 화면이 자기 번호와 /version.json 을 비교해 새 버전을 알아챔 (src/lib/version.ts) */
const buildId = Date.now().toString(36)
const versionFile: Plugin = {
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: buildId }) })
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), versionFile],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  build: {
    // 기본 화면 파일은 약 520kB(압축하면 약 150kB)로, 이 앱 크기에는 괜찮은 수준이라 경고 기준만 올림
    chunkSizeWarningLimit: 600,
  },
})
