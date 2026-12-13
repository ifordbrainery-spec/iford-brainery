// Offline support: a small key–value store on this device, the offline sync queue, and the sync status.
//
//  • kv            IndexedDB (database "mhib-offline"), or localStorage when IndexedDB is unavailable
//                  (private mode in some browsers). Keeps: the latest copy of all app data per account,
//                  the signed-in profile, the accounts list, the sync queue, offline-login checks.
//  • queue         every change made while offline (or while earlier changes are still waiting) is saved
//                  here first, in order, and sent to Supabase as soon as the internet is back.
//  • status        what the header shows: Online • Synced / Offline • 3 changes saved locally / Syncing…

const DB_NAME = 'mhib-offline';
const STORE = 'kv';
const LS = 'mhib-kv:';
let dbp = null;

function idb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no IndexedDB'));
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('IndexedDB blocked'));
    }).catch((e) => { dbp = Promise.reject(e); dbp.catch(() => {}); throw e; });
  }
  return dbp;
}
const tx = (mode, fn) => idb().then((db) => new Promise((resolve, reject) => {
  const t = db.transaction(STORE, mode);
  const req = fn(t.objectStore(STORE));
  t.oncomplete = () => resolve(req?.result);
  t.onerror = () => reject(t.error);
  t.onabort = () => reject(t.error);
}));

export const kv = {
  async get(k) {
    try { const v = await tx('readonly', (s) => s.get(k)); if (v !== undefined) return v; } catch (e) { /* fall back */ }
    try { const v = localStorage.getItem(LS + k); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; }
  },
  async set(k, v) {
    try { await tx('readwrite', (s) => s.put(v, k)); try { localStorage.removeItem(LS + k); } catch (e) { /* ignore */ } return; } catch (e) { /* fall back */ }
    try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* storage full: keep going */ }
  },
  async del(k) {
    try { await tx('readwrite', (s) => s.delete(k)); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(LS + k); } catch (e) { /* ignore */ }
  },
};

// ── network errors (no internet, server unreachable, timeout) vs. real refusals (rules, bad data) ──
export function isNetworkError(e) {
  if (!e) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const m = String(e.message || e.details || e.error_description || e || '');
  return e.name === 'TypeError' || e.name === 'AbortError' || e.name === 'AuthRetryableFetchError' || e.status === 0
    || /failed to fetch|networkerror|network request failed|^load failed|fetch failed|\btimed out\b|\baborted\b|ERR_INTERNET|ERR_NETWORK|ECONNRESET|ECONNREFUSED|ENOTFOUND/i.test(m);
}
// the same change sent twice (sent before the connection dropped): already saved, not an error
export const isDuplicate = (e) => e?.code === '23505' || /duplicate key/i.test(String(e?.message || ''));

// ── status ──
let status = { online: typeof navigator === 'undefined' ? true : navigator.onLine !== false, pending: 0, syncing: false, needsLogin: false, failed: [], lastSync: null };
const listeners = new Set();
export const getStatus = () => status;
export function setStatus(patch) {
  status = { ...status, ...patch };
  listeners.forEach((f) => { try { f(status); } catch (e) { /* ignore */ } });
}
export function onStatus(f) { listeners.add(f); return () => listeners.delete(f); }

// ── queue ──
let queue = [];
let loaded = null;
export function loadQueue() {
  if (!loaded) loaded = kv.get('queue').then((q) => { queue = Array.isArray(q) ? q : []; setStatus({ pending: queue.length }); });
  return loaded;
}
const persist = () => kv.set('queue', queue);
export const queued = () => queue.slice();
// who is signed in on this device: every queued change remembers it, so it is only ever sent with
// that person's own login (another person signing in on the same phone never sends it)
let actor = null;
export const setActor = (uid) => { actor = uid || null; };
export const getActor = () => actor;
export async function enqueue(action) {
  await loadQueue();
  queue.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), a: action, at: new Date().toISOString(), uid: actor });
  await persist();
  setStatus({ pending: queue.length });
}
export async function dropFirst() {
  queue.shift();
  await persist();
  setStatus({ pending: queue.length });
}
export async function clearQueue() { queue = []; await persist(); setStatus({ pending: 0, failed: [] }); }

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => setStatus({ online: true }));
  window.addEventListener('offline', () => setStatus({ online: false }));
}

// ── offline login check ──
// After a successful online sign-in we keep a salted PBKDF2 hash of the password on this device (never the
// password itself), so the same person can open the app again without internet.
const enc = (s) => new TextEncoder().encode(s);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc(salt), iterations: 150000, hash: 'SHA-256' }, key, 256));
}
export async function rememberLogin(login, password, user) {
  try {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    await kv.set('cred:' + login.toLowerCase(), { salt, hash: await pbkdf2(password, salt), user: { id: user.id, email: user.email } });
  } catch (e) { /* no WebCrypto here: offline login just isn't available */ }
}
export async function checkOfflineLogin(login, password) {
  const c = await kv.get('cred:' + login.toLowerCase());
  if (!c) return null;
  try { return (await pbkdf2(password, c.salt)) === c.hash ? c.user : false; } catch (e) { return null; }
}
