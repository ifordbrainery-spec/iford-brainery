// Notification bell for parents/students: unread badge, list, mark read, browser alerts, WhatsApp share.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon.jsx';
import { WaBtn } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { alertsAllowed, alertsSupported, requestAlerts, showAlert } from '../lib/alerts.js';
import { notifShareText, notifText } from '../lib/notifText.js';

const TONE = { green: 'bg-emerald-100 text-emerald-700', red: 'bg-rose-100 text-rose-700', yellow: 'bg-amber-100 text-amber-800', blue: 'bg-navy-100 text-navy-700', gray: 'bg-slate-100 text-slate-600' };

export function timeAgo(iso, lang) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang === 'ml' ? 'ml' : 'en', { numeric: 'auto' });
  if (s < 60) return rtf.format(0, 'second');
  if (s < 3600) return rtf.format(-Math.floor(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), 'hour');
  return rtf.format(-Math.floor(s / 86400), 'day');
}

export function NotificationBell({ sids }) {
  const { state, D, dispatch, t, tx, lang } = useApp();
  const f = useFmt();
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState(alertsSupported() ? Notification.permission : 'unsupported');
  const box = useRef(null);
  const panel = useRef(null);
  const list = state.notifications.filter((n) => sids.includes(n.sid)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60);
  const unread = list.filter((n) => !state.notifRead[n.id]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target) && !panel.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const markAll = () => unread.length && dispatch({ type: 'NOTIF_READ', ids: unread.map((n) => n.id) });
  const enable = async () => setPerm(await requestAlerts());

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} aria-label={`${t('notifications')} (${unread.length})`} aria-expanded={open} className="relative w-10 h-10 grid place-items-center rounded-xl ring-1 ring-slate-200 text-navy-700 hover:bg-slate-50">
        <Icon n="bell" s={18} />
        {unread.length > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold grid place-items-center ring-2 ring-white tabular-nums">{unread.length > 99 ? '99+' : unread.length}</span>}
      </button>
      {open && createPortal(
        // rendered at <body> level so the sticky header/tab bar can't cover or clip it
        <div ref={panel} role="dialog" aria-label={t('notifications')} className="fade fixed inset-x-2 top-3 sm:inset-x-auto sm:right-6 sm:top-[72px] sm:w-[400px] z-[70] bg-white rounded-2xl shadow-2xl ring-1 ring-slate-200 flex flex-col max-h-[80vh]">
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-100">
            <span className="font-bold text-navy-900">{t('notifications')}{unread.length > 0 && <span className="ml-1.5 text-rose-600">· {unread.length}</span>}</span>
            <span className="flex items-center gap-1">
              <button onClick={markAll} disabled={!unread.length} className="text-sm font-semibold text-navy-600 disabled:text-slate-300 min-h-[36px] px-1">{t('mark_all_read')}</button>
              <button onClick={() => setOpen(false)} aria-label={t('close')} className="w-9 h-9 grid place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><Icon n="x" s={17} /></button>
            </span>
          </div>
          {perm === 'default' && (
            <button onClick={enable} className="mx-3 mt-3 rounded-xl bg-navy-50 text-navy-800 text-sm font-semibold px-3 py-2.5 flex items-center gap-2 text-left"><Icon n="bellRing" s={16} />{t('enable_alerts')}</button>
          )}
          {perm === 'denied' && <p className="mx-4 mt-3 text-xs text-slate-500">{t('alerts_blocked')}</p>}
          <ul className="overflow-y-auto p-2">
            {list.map((n) => {
              const s = D.byId[n.sid];
              const txt = notifText(n, { t, tx, f, name: s ? tx(s.name) : '' });
              const isNew = !state.notifRead[n.id];
              return (
                <li key={n.id}>
                  <div onClick={() => isNew && dispatch({ type: 'NOTIF_READ', ids: [n.id] })} className={'flex gap-3 rounded-xl p-2.5 cursor-default ' + (isNew ? 'bg-navy-50/60' : '')}>
                    <span className={'w-10 h-10 shrink-0 rounded-xl grid place-items-center ' + TONE[txt.tone]}><Icon n={txt.icon} s={17} /></span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-start gap-2"><span className={'flex-1 text-sm leading-snug ' + (isNew ? 'font-bold text-navy-900' : 'font-semibold text-slate-700')}>{txt.title}</span>{isNew && <i className="mt-1.5 w-2 h-2 rounded-full bg-rose-600 shrink-0" />}</span>
                      <span className="block text-sm text-slate-600 leading-snug mt-0.5">{txt.body}</span>
                      <span className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-xs text-slate-400">{timeAgo(n.at, lang)}</span>
                        <WaBtn small phone="" label="WhatsApp" text={notifShareText(txt, t)} />
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
            {!list.length && <li className="text-sm text-slate-400 text-center py-8">{t('no_notifs')}</li>}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}

// Shows a system notification for every new unread notification that arrives while the app is open.
export function useBrowserAlerts(sids) {
  const { state, D, t, tx } = useApp();
  const f = useFmt();
  const seen = useRef(null);
  useEffect(() => {
    const mine = state.notifications.filter((n) => sids.includes(n.sid));
    const ids = new Set(mine.map((n) => n.id + '|' + n.at));
    if (seen.current === null) { seen.current = ids; return; }
    const fresh = mine.filter((n) => !seen.current.has(n.id + '|' + n.at) && !state.notifRead[n.id]);
    seen.current = ids;
    if (!fresh.length || !alertsAllowed()) return;
    fresh.slice(0, 3).forEach((n) => {
      const s = D.byId[n.sid];
      const txt = notifText(n, { t, tx, f, name: s ? tx(s.name) : '' });
      showAlert(txt.title, txt.body, n.id);
    });
  }, [state.notifications]);
}
