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
// A new upload is picked up on the next launch: the browser checks sw.js, and when a new version takes over
// the page reloads once so nobody keeps using an old build.
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; window.location.reload(); }
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL || '/'}sw.js`).then((reg) => reg.update().catch(() => {})).catch(() => {});
  });
}
// ask the browser not to clear the offline copy when the phone runs low on space
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
