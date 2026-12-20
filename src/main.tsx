import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import * as data from './lib/data'

// 개발 중에만: 브라우저 콘솔에서 await data.fetchPhases() 처럼 직접 불러 볼 수 있게
if (import.meta.env.DEV) Object.assign(window, { data })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
