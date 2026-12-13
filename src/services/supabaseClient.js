import { createClient } from '@supabase/supabase-js';

// Set these in a .env file (see .env.example). When they are missing the app
// runs in "demo mode" with sample data kept in the browser's localStorage.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Every request gives up after 20 s, so a dead or very slow connection never leaves the app
// waiting: the change is kept in the offline queue instead (src/services/offline.js).
const TIMEOUT = 20000;
function fetchWithTimeout(input, init = {}) {
  if (typeof AbortController === 'undefined') return fetch(input, init);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT);
  if (init.signal) init.signal.addEventListener('abort', () => ctl.abort(), { once: true });
  return fetch(input, { ...init, signal: ctl.signal }).finally(() => clearTimeout(timer));
}

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: { fetch: fetchWithTimeout },
  })
  : null;

// A separate client that never stores a session: used to create a new login with signUp() without
// signing the admin out (only when the database functions of upgrade 014 aren't installed yet).
export function makeTempClient() {
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'mhib-temp-signup' },
    global: { fetch: fetchWithTimeout },
  });
}

// The session saved on this device by Supabase Auth (localStorage "sb-<project>-auth-token").
// Used when the server can't be reached: the app opens with it instead of showing the login screen.
export function storedSession() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!/^sb-.+-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k));
      const s = v?.currentSession || v;
      if (s?.user?.id) return s;
    }
  } catch (e) { /* ignore */ }
  return null;
}
export function forgetStoredSession() {
  try {
    const ks = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.+-auth-token/.test(k)) ks.push(k); }
    ks.forEach((k) => localStorage.removeItem(k));
  } catch (e) { /* ignore */ }
}
