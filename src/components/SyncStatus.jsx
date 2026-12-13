// Header indicator for the offline sync (Supabase mode):
//   green  "Online • Synced"
//   amber  "Offline • 3 changes saved locally"   (or "3 changes waiting" while the connection is back
//          but sending hasn't finished, or "Sign in to sync" after an offline-only login)
//   blue   "Syncing…"
//   red    "2 changes not saved" (the database refused them — tap to see why)
// plus a "Sync now" button. Sends the queue automatically when the internet comes back, and checks
// every 20 s while offline.
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Btn, Field, Modal } from './ui.jsx';
import { useApp } from '../context.js';
import { DataService } from '../services/dataService.js';
import { getStatus, isNetworkError, onStatus, setStatus } from '../services/offline.js';
import { supabase } from '../services/supabaseClient.js';

export function useSyncStatus() {
  const [s, setS] = useState(getStatus());
  useEffect(() => onStatus(setS), []);
  return s;
}

// is the server reachable? (a tiny read)
async function probe() {
  try {
    const { error } = await supabase.from('classes').select('id').limit(1);
    if (error && isNetworkError(error)) return false;
    return true;
  } catch (e) { return false; }
}

export function SyncStatus({ onSynced, email }) {
  const { t, toast } = useApp();
  const s = useSyncStatus();
  const [relogin, setRelogin] = useState(false);
  const [showFailed, setShowFailed] = useState(false);
  const busy = useRef(false);

  const sync = async (manual) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const reachable = await probe();
      setStatus({ online: reachable });
      if (!reachable) { if (manual) toast(t('still_offline')); return; }
      const r = await DataService.flush();
      if (r.waiting && getStatus().needsLogin) { if (manual) setRelogin(true); return; }
      if (r.failed?.length) toast(t('sync_failed_n').replace('{n}', r.failed.length));
      else if (r.done) toast(t('synced_n').replace('{n}', r.done));
      if (!r.left) onSynced?.(r.done > 0 || manual);
    } finally { busy.current = false; }
  };

  // automatic: when the browser says we're back online, at start, and every 20 s while something waits / offline
  useEffect(() => {
    const on = () => sync(false);
    window.addEventListener('online', on);
    const first = setTimeout(on, 800);
    const iv = setInterval(() => { const st = getStatus(); if (!st.online || st.pending) on(); }, 20000);
    return () => { window.removeEventListener('online', on); clearTimeout(first); clearInterval(iv); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  let tone; let text; let icon;
  if (s.syncing) { tone = 'bg-sky-50 text-sky-800 ring-sky-200'; text = t('sync_syncing'); icon = 'refresh'; }
  else if (s.failed?.length) { tone = 'bg-rose-50 text-rose-800 ring-rose-200'; text = t('sync_failed_n').replace('{n}', s.failed.length); icon = 'alert'; }
  else if (!s.online) { tone = 'bg-amber-50 text-amber-900 ring-amber-200'; text = s.pending ? t('sync_offline_n').replace('{n}', s.pending) : t('sync_offline'); icon = 'cloudOff'; }
  else if (s.pending && s.needsLogin) { tone = 'bg-amber-50 text-amber-900 ring-amber-200'; text = t('sync_login_n').replace('{n}', s.pending); icon = 'key'; }
  else if (s.pending) { tone = 'bg-amber-50 text-amber-900 ring-amber-200'; text = t('sync_waiting_n').replace('{n}', s.pending); icon = 'clock'; }
  else { tone = 'bg-emerald-50 text-emerald-800 ring-emerald-200'; text = t('sync_ok'); icon = 'cloud'; }

  return (
    <div className="flex items-center gap-1.5" role="status" aria-live="polite">
      <button type="button" onClick={() => (s.failed?.length ? setShowFailed(true) : s.needsLogin ? setRelogin(true) : sync(true))}
        className={'inline-flex items-center gap-1.5 rounded-full ring-1 ring-inset px-3 min-h-[36px] text-xs font-bold whitespace-nowrap ' + tone} title={t('sync_now')} data-sync={s.syncing ? 'syncing' : !s.online ? 'offline' : s.pending ? 'pending' : 'ok'}>
        <span className={'w-2 h-2 rounded-full ' + (s.syncing ? 'bg-sky-500 animate-pulse' : s.failed?.length ? 'bg-rose-500' : !s.online || s.pending ? 'bg-amber-500' : 'bg-emerald-500')} />
        <Icon n={icon} s={13} c={s.syncing ? 'animate-spin' : ''} />{text}
      </button>
      {(s.pending > 0 || !s.online) && !s.syncing && (
        <button type="button" onClick={() => (s.needsLogin ? setRelogin(true) : sync(true))} className="inline-flex items-center gap-1 rounded-full bg-navy-700 text-white px-3 min-h-[36px] text-xs font-bold whitespace-nowrap hover:bg-navy-800">
          <Icon n="refresh" s={13} />{t('sync_now')}
        </button>
      )}
      {relogin && <ReLogin email={email} onClose={() => setRelogin(false)} onDone={() => { setRelogin(false); setStatus({ needsLogin: false }); setTimeout(() => sync(true), 300); }} />}
      {showFailed && (
        <Modal open onClose={() => setShowFailed(false)} title={t('sync_failed_t')}>
          <p className="text-sm text-slate-600 mb-3">{t('sync_failed_help')}</p>
          <ul className="space-y-2 text-sm max-h-72 overflow-y-auto">
            {s.failed.map((f, i) => <li key={i} className="rounded-xl bg-rose-50 p-2.5"><b>{t('act_' + f.type) !== 'act_' + f.type ? t('act_' + f.type) : f.type}</b><span className="block text-xs text-rose-800 break-words">{f.msg}</span></li>)}
          </ul>
          <div className="flex justify-end mt-4"><Btn on={() => { setStatus({ failed: [] }); setShowFailed(false); }}>{t('ok_got_it')}</Btn></div>
        </Modal>
      )}
    </div>
  );
}

// After an offline-only login: sign in again (online) so the waiting changes can be sent.
function ReLogin({ email, onClose, onDone }) {
  const { t } = useApp();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setErr(isNetworkError(error) ? t('still_offline') : t('signin_err'));
    else onDone();
  };
  return (
    <Modal open onClose={onClose} title={t('sync_login_t')}>
      <form onSubmit={go} className="space-y-3.5">
        <p className="text-sm text-slate-600">{t('sync_login_help')}</p>
        <Field label={t('password')} err={err || null}><input type="password" className="fld" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" autoFocus aria-label={t('password')} /></Field>
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit" disabled={busy || !pw}>{t('sign_in')}</Btn></div>
      </form>
    </Modal>
  );
}
