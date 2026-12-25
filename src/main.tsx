import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import * as data from './lib/data'
import { watchVersion } from './lib/version'

// 개발 중에만: 브라우저 콘솔에서 await data.fetchPhases() 처럼 직접 불러 볼 수 있게
if (import.meta.env.DEV) Object.assign(window, { data })

// 배포된 앱에서만: 새 버전이 올라오면 자동으로 새로고침
if (import.meta.env.PROD) watchVersion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
