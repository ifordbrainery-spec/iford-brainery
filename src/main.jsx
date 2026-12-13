import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker (public/sw.js): the app opens and runs without internet once installed,
// and shows system notifications (src/lib/alerts.js).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL || '/'}sw.js`).catch(() => {});
  });
}
// ask the browser not to clear the offline copy when the phone runs low on space
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
