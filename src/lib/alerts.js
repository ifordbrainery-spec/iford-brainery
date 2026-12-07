// Browser (system) notifications. Shown while the app is open or in a background tab.
// Uses the service worker (public/sw.js) when available — required on Android Chrome.
export const alertsSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const alertsAllowed = () => alertsSupported() && Notification.permission === 'granted';

export async function requestAlerts() {
  if (!alertsSupported()) return 'unsupported';
  try { return await Notification.requestPermission(); } catch (e) { return 'denied'; }
}

export async function showAlert(title, body, tag) {
  if (!alertsAllowed()) return;
  const opts = { body, tag, icon: '/icon-192.png', badge: '/favicon.png' };
  try {
    const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
    if (reg) { await reg.showNotification(title, opts); return; }
    new Notification(title, opts); // eslint-disable-line no-new
  } catch (e) { /* not available on this device */ }
}
