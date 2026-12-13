// Manarul Huda IFORD Brainery — service worker
//
// 1. Offline app: the app itself (index.html, the built JavaScript/CSS in /assets/, icons, manifest, fonts)
//    is saved on the device, so the installed app opens and runs with no internet at all.
//      • pages:         network first (a new version is picked up when online), saved copy when offline
//      • /assets/*:     saved copy first (file names change with every build, so they never go stale)
//      • fonts, icons:  saved copy, refreshed in the background
//    Data is NOT cached here: the app keeps its own offline copy and sync queue (src/services/offline.js),
//    and requests to Supabase always go to the network.
// 2. System notifications: tapping one focuses (or opens) the app.
// app build 3.1.0 — a changed file makes every installed copy update itself
const SHELL = 'mhib-shell-v4';
const ASSETS = 'mhib-assets-v4';
const RUNTIME = 'mhib-runtime-v4';
const KEEP = [SHELL, ASSETS, RUNTIME];
const scope = new URL(self.registration.scope);
const u = (p) => new URL(p, scope).href;
const SHELL_FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon.png', './favicon-32.png', './logo.png'].map(u);

// the built files index.html loads (e.g. /assets/index-3f9a1c.js and .css)
const assetsIn = (html) => [...html.matchAll(/(?:src|href)="([^"]+\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], scope).href);

async function precache() {
  const shell = await caches.open(SHELL);
  await Promise.all(SHELL_FILES.map((f) => shell.add(new Request(f, { cache: 'reload' })).catch(() => {})));
  try {
    const res = await fetch(u('./index.html'), { cache: 'reload' });
    if (res.ok) {
      const html = await res.clone().text();
      await shell.put(u('./index.html'), res.clone());
      await shell.put(u('./'), res);
      const assets = await caches.open(ASSETS);
      await Promise.all(assetsIn(html).map((a) => assets.add(a).catch(() => {})));
    }
  } catch (e) { /* offline during install: filled in on the next visit */ }
}

self.addEventListener('install', (e) => { e.waitUntil(precache().then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// after a new index.html arrives: keep its files, drop the ones from older builds
async function refreshAssets(html) {
  const want = new Set(assetsIn(html));
  const c = await caches.open(ASSETS);
  await Promise.all([...want].map(async (a) => { if (!(await c.match(a))) await c.add(a).catch(() => {}); }));
  for (const req of await c.keys()) if (!want.has(req.url)) await c.delete(req);
}

async function page(req) {
  const shell = await caches.open(SHELL);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4000); // slow network: don't keep the person waiting
    const res = await fetch(req, { signal: ctl.signal });
    clearTimeout(timer);
    if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
      const copy = res.clone();
      copy.text().then((html) => { shell.put(u('./index.html'), new Response(html, { headers: { 'Content-Type': 'text/html' } })); refreshAssets(html); }).catch(() => {});
    }
    return res;
  } catch (e) {
    return (await shell.match(u('./index.html'))) || (await shell.match(u('./'))) || new Response('<h1>Offline</h1><p>Open the app once with internet.</p>', { headers: { 'Content-Type': 'text/html' } });
  }
}

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || new Response('', { status: 504 });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === scope.origin) { e.respondWith(page(req)); return; }
  if (url.origin === scope.origin) {
    if (url.pathname.includes('/assets/')) { e.respondWith(cacheFirst(req, ASSETS)); return; }
    if (url.pathname.endsWith('/sw.js')) return;
    e.respondWith(staleWhileRevalidate(req, SHELL));
    return;
  }
  // Google Fonts (the app's typefaces)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { e.respondWith(staleWhileRevalidate(req, RUNTIME)); return; }
  // student photos (public Supabase Storage files): saved copy, refreshed in the background
  if (url.pathname.includes('/storage/v1/object/public/')) { e.respondWith(staleWhileRevalidate(req, RUNTIME)); return; }
  // everything else (the Supabase API) goes straight to the network
});

self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      for (const c of cs) if ('focus' in c) return c.focus();
      return self.clients.openWindow(u('./'));
    }),
  );
});
