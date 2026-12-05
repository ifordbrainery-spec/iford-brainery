// Student points: quick +/- buttons, history, and the automatic leaderboard.
import { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Avatar, Card, Empty, Seg, WaBtn } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { CURM, FEE_MONTHS, POINT_CAT, POINT_CATS, YEAR_END, YEAR_START } from '../data/constants.js';
import { TODAY, uid } from '../lib/utils.js';
import { notifShareText, notifText } from '../lib/notifText.js';
import { DataService } from '../services/dataService.js';
import { monthRange, pointTotals, rankRows } from '../store/selectors.js';

export const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');

/* One-tap buttons for one student. Optional reason + date apply to the next tap. */
export function PointsPanel({ s }) {
  const { dispatch, t, tx, toast, me } = useApp();
  const [note, setNote] = useState('');
  const [date, setDate] = useState(TODAY);
  const [custom, setCustom] = useState(null); // category waiting for a number
  const [val, setVal] = useState('');

  const add = (cat, delta) => {
    const p = { id: 'p' + uid() + uid(), sid: s.id, delta, cat: cat.k, reason: note.trim() || null, date, by: me || null };
    dispatch({ type: 'POINT_ADD', p });
    toast(`${signed(delta)} ${t('pts')} · ${tx(s.name)}`);
    setNote(''); setCustom(null); setVal('');
  };
  const tap = (cat) => (cat.d == null ? (setCustom(cat), setVal('')) : add(cat, cat.d));
  const submitCustom = (e) => {
    e.preventDefault();
    const n = Math.round(Math.abs(+val));
    if (!n || n > 100) return;
    add(custom, custom.sign * n);
  };

  const Btn = ({ c }) => {
    const plus = (c.d ?? c.sign) > 0;
    return (
      <button type="button" onClick={() => tap(c)} className={'flex items-center gap-2 rounded-xl px-3 min-h-[48px] text-left text-sm font-semibold ring-1 ring-inset transition active:scale-[.98] ' + (plus ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100' : 'bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100') + (custom?.k === c.k ? ' ring-2' : '')}>
        <Icon n={c.icon} s={16} />
        <span className="flex-1 min-w-0 leading-tight">{tx(c.name)}</span>
        <span className="tabular-nums font-extrabold whitespace-nowrap">{c.d == null ? (plus ? '+ ?' : '− ?') : signed(c.d)}</span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <input className="fld" placeholder={t('reason_opt')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
        <input type="date" className="fld sm:!w-44" value={date} max={TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t('date')} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{POINT_CATS.filter((c) => (c.d ?? c.sign) > 0).map((c) => <Btn key={c.k} c={c} />)}</div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{POINT_CATS.filter((c) => (c.d ?? c.sign) < 0).map((c) => <Btn key={c.k} c={c} />)}</div>
      {custom && (
        <form onSubmit={submitCustom} className="flex gap-2 items-center rounded-xl bg-slate-50 p-2">
          <span className={'font-extrabold text-lg w-6 text-center ' + (custom.sign > 0 ? 'text-emerald-700' : 'text-rose-700')}>{custom.sign > 0 ? '+' : '−'}</span>
          <input autoFocus type="number" inputMode="numeric" min="1" max="100" className="fld !w-28" placeholder="1–100" value={val} onChange={(e) => setVal(e.target.value)} aria-label={t('pts')} />
          <button type="submit" disabled={!val} className="rounded-xl bg-navy-700 text-white font-semibold px-4 min-h-[44px] disabled:opacity-40">{t('add')}</button>
          <button type="button" onClick={() => setCustom(null)} className="rounded-xl px-3 min-h-[44px] text-slate-500">{t('cancel')}</button>
        </form>
      )}
    </div>
  );
}

/* List of point entries (newest first). Staff can delete and message the parent. */
export function PointsHistory({ sid, limit = 50, showName }) {
  const { state, D, dispatch, t, tx, role, toast } = useApp();
  const f = useFmt();
  const [armed, setArmed] = useState(null);
  const staff = role === 'admin';
  const list = state.points.filter((p) => !sid || p.sid === sid).slice(0, limit);
  if (!list.length) return <Empty />;
  const del = (p) => {
    if (armed !== p.id) { setArmed(p.id); setTimeout(() => setArmed(null), 3000); return; }
    dispatch({ type: 'POINT_DEL', id: p.id }); setArmed(null); toast(t('removed'));
  };
  return (
    <ul className="divide-y divide-slate-100">
      {list.map((p) => {
        const s = D.byId[p.sid];
        const cat = POINT_CAT[p.cat];
        const txt = s && notifText({ kind: 'points', data: { delta: p.delta, cat: p.cat, reason: p.reason, date: p.date } }, { t, tx, f, name: tx(s.name) });
        return (
          <li key={p.id} className="py-2.5 flex items-center gap-3">
            <span className={'w-10 h-10 shrink-0 rounded-xl grid place-items-center font-extrabold text-sm tabular-nums ' + (p.delta > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')}>{signed(p.delta)}</span>
            <span className="flex-1 min-w-0">
              {showName && s && <span className="block text-sm font-bold text-navy-900 truncate">{tx(s.name)} <span className="font-normal text-slate-500">· {t('cls')} {s.cls}</span></span>}
              <span className="block text-sm font-medium text-slate-800 truncate">{p.reason || (cat ? tx(cat.name) : p.cat)}</span>
              <span className="block text-xs text-slate-500">{f.d(p.date)}{p.reason && cat ? ' · ' + tx(cat.name) : ''}{p.by ? ' · ' + tx(p.by) : ''}</span>
            </span>
            {staff && s && <WaBtn small phone={s.whatsapp || s.phone} label="" text={notifShareText(txt, t)} />}
            {staff && (
              <button onClick={() => del(p)} title={t('del')} aria-label={t('del')} className={'h-9 rounded-xl grid place-items-center shrink-0 ' + (armed === p.id ? 'px-2.5 bg-rose-600 text-white text-xs font-semibold' : 'w-9 text-slate-400 hover:text-rose-600 hover:bg-rose-50')}>
                {armed === p.id ? t('reset2') : <Icon n="trash" s={15} />}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* Ranking rows for a date range. Staff/demo: computed from loaded points.
   Parents/students in Supabase mode only load their own child's points, so the
   ranking comes from the `points_leaderboard` database function (totals only). */
export function useLeaderboard(from, to) {
  const { state, role } = useApp();
  const remoteFamily = DataService.mode === 'supabase' && role !== 'admin';
  const [remote, setRemote] = useState(null);
  const version = state.points.length + '|' + (state.points[0]?.id || '');
  useEffect(() => {
    if (!remoteFamily) return undefined;
    let on = true;
    DataService.leaderboard(from, to).then((r) => on && setRemote(r)).catch(() => on && setRemote([]));
    return () => { on = false; };
  }, [from, to, remoteFamily, version]);
  return useMemo(() => {
    if (remoteFamily) return remote ? rankRows(remote) : null;
    const tot = pointTotals(state.points, from, to);
    return rankRows(state.students.map((s) => ({ s, ...(tot[s.id] || { total: 0, plus: 0, minus: 0 }) })));
  }, [remoteFamily, remote, state.points, state.students, from, to]);
}

export const monthsSoFar = () => FEE_MONTHS.filter((m) => m <= CURM);

/* Monthly toppers (Class 7, Class 9, Star of the Month) + full ranking; or the whole academic year. */
export function Leaderboard({ highlight }) {
  const { t, tx } = useApp();
  const f = useFmt();
  const months = monthsSoFar();
  const [mode, setMode] = useState('month');
  const [ym, setYm] = useState(months[months.length - 1]);
  const [cls, setCls] = useState('all');
  const [all, setAll] = useState(false);
  const [from, to] = mode === 'month' ? monthRange(ym) : [YEAR_START, YEAR_END];
  const rows = useLeaderboard(from, to);
  if (!rows) return <Card c="p-6 text-center text-slate-500">{t('loading')}</Card>;

  const top = (c) => rankRows(rows.filter((r) => (!c || r.s.cls === c) && (r.plus || r.minus)))[0];
  const cards = [
    ['star', mode === 'month' ? t('star_month') : t('star_year'), top(null)],
    ['c7', t('topper') + ' · ' + t('cls7'), top('7')],
    ['c9', t('topper') + ' · ' + t('cls9'), top('9')],
  ];
  const list = cls === 'all' ? rows : rankRows(rows.filter((r) => r.s.cls === cls));
  // full ranking (students without points share the 0 rank); top 10 + your child until expanded
  const shown = all ? list : list.filter((r, i) => i < 10 || r.s.id === highlight);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <Seg val={mode} on={setMode} opts={[['month', t('monthly')], ['year', t('overall_rank')]]} />
        {mode === 'month' && (
          <select className="fld !w-auto" value={ym} onChange={(e) => setYm(e.target.value)} aria-label={t('month')}>
            {[...months].reverse().map((m) => <option key={m} value={m}>{new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString(f.loc, { month: 'long', year: 'numeric' })}</option>)}
          </select>
        )}
        {mode === 'year' && <span className="text-sm text-slate-500">{f.d(YEAR_START)} – {f.d(YEAR_END)}</span>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {cards.map(([k, label, r], i) => (
          <div key={k} className={'relative overflow-hidden rounded-2xl p-5 ' + (i === 0 ? 'bg-gradient-to-br from-navy-800 to-navy-600 text-white' : 'bg-white border border-slate-200/80')}>
            <div className={'flex items-center gap-1.5 text-sm font-bold ' + (i === 0 ? 'text-amber-300' : 'text-navy-700')}><Icon n={i === 0 ? 'crown' : 'medal'} s={16} />{label}</div>
            {r ? (
              <div className="flex items-center gap-3 mt-3">
                <Avatar name={r.s.name} photo={r.s.photo} size={52} />
                <div className="min-w-0">
                  <div className={'font-extrabold text-lg leading-tight truncate ' + (i === 0 ? '' : 'text-navy-900')}>{tx(r.s.name)}</div>
                  <div className={'text-sm ' + (i === 0 ? 'text-navy-100' : 'text-slate-500')}>{t('cls')} {r.s.cls} · <b className="tabular-nums">{signed(r.total)}</b> {t('pts')}</div>
                </div>
              </div>
            ) : <div className={'mt-3 text-sm ' + (i === 0 ? 'text-navy-100' : 'text-slate-400')}>{t('no_points')}</div>}
          </div>
        ))}
      </div>

      <Card c="overflow-hidden">
        <div className="p-4 flex items-center justify-between gap-3 flex-wrap border-b border-slate-100">
          <h3 className="font-bold text-navy-900">{t('ranking')} · {list.length} {t('students_n')}</h3>
          <Seg val={cls} on={setCls} opts={[['all', t('all')], ['7', t('cls7')], ['9', t('cls9')]]} />
        </div>
        {shown.length ? (
          <ol className="divide-y divide-slate-100">
            {shown.map((r) => (
              <li key={r.s.id} className={'px-4 py-2.5 flex items-center gap-3 ' + (r.s.id === highlight ? 'bg-amber-50' : '')}>
                <span className={'w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-extrabold ' + (r.rank === 1 ? 'bg-amber-400 text-white' : r.rank === 2 ? 'bg-slate-300 text-slate-800' : r.rank === 3 ? 'bg-orange-300 text-orange-900' : 'bg-slate-100 text-slate-600')}>{r.rank}</span>
                <Avatar name={r.s.name} photo={r.s.photo} size={34} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-sm truncate">{tx(r.s.name)}</span>
                  <span className="block text-xs text-slate-500">{t('cls')} {r.s.cls}{r.plus > 0 && <span className="text-emerald-700"> · +{r.plus}</span>}{r.minus > 0 && <span className="text-rose-700"> · −{r.minus}</span>}</span>
                </span>
                <span className="font-extrabold tabular-nums text-navy-900 w-14 text-right">{signed(r.total)}</span>
              </li>
            ))}
          </ol>
        ) : <Empty />}
        {list.length > shown.length && (
          <button onClick={() => setAll(true)} className="w-full min-h-[48px] border-t border-slate-100 text-sm font-semibold text-navy-600 hover:bg-slate-50">{t('show_all')} ({list.length})</button>
        )}
      </Card>
    </div>
  );
}

/* Small summary for one student: this month, rank in class, academic year. */
export function PointsSummary({ sid }) {
  const { D, t } = useApp();
  const s = D.byId[sid];
  const [mf, mt] = monthRange(CURM);
  const month = useLeaderboard(mf, mt);
  const year = useLeaderboard(YEAR_START, YEAR_END);
  if (!s || !month || !year) return null;
  const inCls = (rows) => rankRows(rows.filter((r) => r.s.cls === s.cls));
  const mr = inCls(month).find((r) => r.s.id === sid);
  const yr = inCls(year).find((r) => r.s.id === sid);
  const n = month.filter((r) => r.s.cls === s.cls).length;
  const split = (r) => [r?.plus ? '+' + r.plus : '', r?.minus ? '−' + r.minus : ''].filter(Boolean).join(' · ') || null;
  const box = (label, value, sub) => (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-4">
      <div className="text-sm text-slate-500 font-medium">{label}</div>
      <div className="text-[28px] leading-tight font-extrabold text-navy-900 tabular-nums">{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {box(t('pts_month'), signed(mr?.total || 0), split(mr))}
      {box(t('rank_month'), mr && (mr.plus || mr.minus) ? '#' + mr.rank : '—', `${t('cls')} ${s.cls}${n ? ' · ' + n + ' ' + t('students_n') : ''}`)}
      {box(t('pts_year'), signed(yr?.total || 0), split(yr))}
      {box(t('rank_year'), yr && (yr.plus || yr.minus) ? '#' + yr.rank : '—', `${t('cls')} ${s.cls}`)}
    </div>
  );
}

