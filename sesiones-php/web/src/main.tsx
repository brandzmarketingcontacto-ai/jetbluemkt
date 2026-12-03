import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './globals.css'

async function start() {
  if (import.meta.env.VITE_DEMO !== '1' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => null)
  }
  if (import.meta.env.VITE_DEMO === '1') (await import('@/demo/mock')).installMockApi()
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
}

void start()
