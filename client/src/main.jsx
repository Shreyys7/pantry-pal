import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
  window.addEventListener('online', async () => {
    const queued = JSON.parse(localStorage.getItem('pantrypal-offline-queue') || '[]');
    for (const operation of queued) {
      try {
        await fetch(operation.input, { ...operation.init, credentials: 'same-origin' });
      } catch {
        return;
      }
    }
    if (queued.length) localStorage.removeItem('pantrypal-offline-queue');
  });
}
