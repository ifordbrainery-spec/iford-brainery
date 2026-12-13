import { GROUPS, classIds, classOpts, findPointCat, groupName, pointCats } from '../lib/school.js';
// Student points: quick +/- buttons, history, and the automatic leaderboard.
import { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Avatar, Btn, Card, Empty, Field, Modal, Seg, WaBtn } from './ui.jsx';
import { ConfirmDelete, useConfirm } from './ConfirmDelete.jsx';
import { useApp, useFmt } from '../context.js';
import { CURM, FEE_MONTHS, YEAR_END, YEAR_START } from '../data/constants.js';
import { TODAY, uid } from '../lib/utils.js';
import { notifShareText, notifText } from '../lib/notifText.js';
import { DataService } from '../services/dataService.js';
import { monthRange, pointTotals, rankRows } from '../store/selectors.js';

export const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');

/* Award points to one student.
   Mode "Add points (+)": tap an activity (one tap) or type a one-time activity.
   Mode "Deduct points (−)": the same activities take points away, plus a quick deduction with a reason.
   The optional note and date apply to the next award. Adding the same activity for the same student
   twice on one day asks "Already added today — add anyway?". The last award can be undone at once. */
export function PointsPanel({ s }) {
  const { state, dispatch, t, tx, lang, toast, me, canEdit } = useApp();
  const [mode, setMode] = useState('add');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(TODAY);
  const [one, setOne] = useState({ text: '', val: '' });
  const [manage, setManage] = useState(false);
  const [dup, setDup] = useState(null);   // award waiting for "add anyway?"
  const [last, setLast] = useState(null); // last award (for Undo)
  const [ded, setDed] = useState({ val: '', reason: '', err: null });
  const cats = pointCats();
  const groups = [...new Set(cats.map((c) => c.group || ''))];
  const sign = mode === 'add' ? 1 : -1;

  const sameDay = (p) => (state.points || []).find((x) => x.sid === s.id && x.date === p.date && Math.sign(x.delta) === Math.sign(p.delta)
    && (p.cat === 'custom' ? x.cat === 'custom' && tx(x.title).trim().toLowerCase() === tx(p.title).trim().toLowerCase() : x.cat === p.cat));
  const commit = async (p) => {
    setDup(null);
    if (await dispatch({ type: 'POINT_ADD', p })) {
      toast(`${signed(p.delta)} ${t('pts')} · ${tx(s.name)}`);
      setLast(p); setNote('');
      return true;
    }
    return false;
  };
  const award = (delta, cat, title, reason) => {
    const p = { id: 'p' + uid() + uid(), sid: s.id, delta, cat, title, reason: (reason ?? note).trim() || null, date, by: me || null };
    if (sameDay(p)) { setDup(p); return; }
    commit(p);
  };
  const undo = async () => {
    const p = last; setLast(null);
    if (p && await dispatch({ type: 'POINT_DEL', id: p.id })) toast(t('pt_undone'));
  };
  const oneOff = (e) => {
    e.preventDefault();
    const n = Math.round(Math.abs(+one.val));
    if (!one.text.trim() || !n || n > 100) return;
    award(sign * n, 'custom', { en: one.text.trim(), ml: one.text.trim() });
    setOne({ text: '', val: '' });
  };
  const deduct = (e) => {
    e.preventDefault();
    const n = Math.round(Math.abs(+ded.val));
    if (!n || n > 100) { setDed({ ...ded, err: '1–100' }); return; }
    if (!ded.reason.trim()) { setDed({ ...ded, err: t('reason_needed') }); return; }
    award(-n, 'custom', { en: ded.reason.trim(), ml: ded.reason.trim() }, ded.reason);
    setDed({ val: '', reason: '', err: null });
  };

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-xl bg-slate-100 p-1" role="group" aria-label={t('pt_mode')}>
        {[['add', '+', t('pt_add_mode')], ['deduct', '−', t('pt_deduct_mode')]].map(([k, sym, label]) => (
          <button key={k} type="button" onClick={() => setMode(k)} aria-pressed={mode === k}
            className={'px-3.5 min-h-[40px] rounded-lg text-sm font-bold inline-flex items-center gap-1.5 ' + (mode === k ? (k === 'add' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white') : 'text-slate-600')}>
            <span className="text-base leading-none">{sym}</span>{label}
          </button>
        ))}
      </div>
      {last && (
        <div className="rounded-xl bg-navy-50 text-navy-900 px-3 py-2 text-sm flex items-center gap-2 flex-wrap">
          <Icon n="check" s={15} /><span className="flex-1 min-w-0">{t('pt_added')}: <b>{signed(last.delta)}</b> · {tx(last.title)}</span>
          <button type="button" onClick={undo} className="inline-flex items-center gap-1 font-semibold text-rose-700 min-h-[32px] px-2 rounded-lg hover:bg-rose-50"><Icon n="undo" s={14} />{t('undo')}</button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <input className="fld" placeholder={t('reason_opt')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} aria-label={t('reason_opt')} />
        <input type="date" className="fld sm:!w-44" value={date} max={TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t('date')} />
      </div>
      {mode === 'deduct' && (
        <form onSubmit={deduct} className="rounded-xl bg-rose-50 ring-1 ring-rose-100 p-3 space-y-2" noValidate>
          <div className="text-sm font-bold text-rose-800">{t('pt_deduct_title')}</div>
          <div className="flex flex-wrap gap-2 items-center">
            {[1, 2, 3, 5, 10].map((n) => (
              <button key={n} type="button" onClick={() => setDed({ ...ded, val: String(n), err: null })} aria-pressed={+ded.val === n}
                className={'w-12 min-h-[40px] rounded-xl font-extrabold tabular-nums ring-1 ring-inset ' + (+ded.val === n ? 'bg-rose-600 text-white ring-rose-600' : 'bg-white text-rose-700 ring-rose-200')}>−{n}</button>
            ))}
            <input type="number" inputMode="numeric" min="1" max="100" className="fld !w-24" placeholder={t('pts')} value={ded.val} onChange={(e) => setDed({ ...ded, val: e.target.value, err: null })} aria-label={t('pt_deduct_amount')} />
          </div>
          <div className="flex flex-wrap gap-2">
            <input className="fld w-full sm:w-auto sm:flex-1 sm:min-w-[200px]" placeholder={t('pt_deduct_reason')} value={ded.reason} onChange={(e) => setDed({ ...ded, reason: e.target.value, err: null })} maxLength={80} aria-label={t('pt_deduct_reason')} />
            <button type="submit" className="rounded-xl bg-rose-600 text-white font-semibold px-4 min-h-[44px]">− {t('minus_pts')}</button>
          </div>
          {ded.err && <p className="text-xs text-rose-700 font-semibold">{ded.err}</p>}
        </form>
      )}
      {mode === 'deduct' && cats.length > 0 && <div className="text-xs text-slate-500">{t('pt_deduct_cats')}</div>}
      {groups.map((g) => (
        <div key={g}>
          <div className="text-xs font-bold text-slate-500 mb-1.5">{groupName(g, lang)}</div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {cats.filter((c) => (c.group || '') === g).map((c) => {
              const v = mode === 'add' ? c.points : -Math.abs(c.points);
              return (
                <button key={c.id} type="button" onClick={() => award(v, c.id, c.title)}
                  className={'flex items-center gap-2 rounded-xl px-3 min-h-[48px] text-left text-sm font-semibold ring-1 ring-inset transition active:scale-[.98] ' + (v > 0 ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100' : 'bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100')}>
                  <span className="flex-1 min-w-0 leading-tight">{tx(c.title)}</span>
                  <span className="tabular-nums font-extrabold whitespace-nowrap">{signed(v)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!cats.length && <p className="text-sm text-slate-500">{t('no_activities')}</p>}
      {mode === 'add' && (
        <form onSubmit={oneOff} className="rounded-xl bg-slate-50 p-2.5 space-y-2">
          <div className="text-xs font-bold text-slate-500">{t('one_time')}</div>
          <div className="flex flex-wrap gap-2 items-center">
            <input className="fld flex-1 min-w-[180px]" placeholder={t('one_time_ph')} value={one.text} onChange={(e) => setOne({ ...one, text: e.target.value })} maxLength={80} aria-label={t('one_time')} />
            <input type="number" inputMode="numeric" min="1" max="100" className="fld !w-24" placeholder={t('pts')} value={one.val} onChange={(e) => setOne({ ...one, val: e.target.value })} aria-label={t('pts')} />
            <button type="submit" disabled={!one.text.trim() || !one.val} className="rounded-xl bg-emerald-600 text-white font-semibold px-4 min-h-[44px] disabled:opacity-40">+ {t('add')}</button>
          </div>
        </form>
      )}
      {canEdit && <button type="button" onClick={() => setManage(true)} className="text-sm font-semibold text-navy-600 inline-flex items-center gap-1.5 min-h-[36px]"><Icon n="edit" s={14} />{t('manage_activities')}</button>}
      {manage && <ActivityManager onClose={() => setManage(false)} />}
      {dup && (
        <Modal open onClose={() => setDup(null)} title={t('pt_dup_title')}>
          <div className="space-y-4">
            <div className="flex gap-3 items-start">
              <span className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 grid place-items-center shrink-0"><Icon n="alert" s={20} /></span>
              <p className="text-[15px] font-semibold text-navy-900 pt-1">{t('pt_dup_q')}<span className="block text-sm font-normal text-slate-600 mt-1">{tx(s.name)} · {tx(dup.title)} · {signed(dup.delta)} · {dup.date}</span></p>
            </div>
            <div className="flex justify-end gap-2">
              <Btn kind="ghost" on={() => setDup(null)}>{t('cancel')}</Btn>
              <Btn on={() => commit(dup)}>{t('pt_add_anyway')}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* Edit one point entry: activity, + or −, points, reason, date */
export function PointEditForm({ p, onClose }) {
  const { D, dispatch, t, tx, toast } = useApp();
  const cats = pointCats();
  const s = D.byId[p.sid];
  const known = cats.some((c) => c.id === p.cat);
  const [f, setF] = useState({ cat: known ? p.cat : 'custom', title: tx(p.title) || '', sign: p.delta < 0 ? -1 : 1, val: String(Math.abs(p.delta)), reason: p.reason || '', date: p.date });
  const [err, setErr] = useState(null);
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErr(null); };
  const pick = (id) => {
    const c = cats.find((x) => x.id === id);
    setF((o) => (c ? { ...o, cat: id, title: tx(c.title), sign: c.points < 0 ? -1 : 1, val: String(Math.abs(c.points)) } : { ...o, cat: 'custom' }));
  };
  const save = async (e) => {
    e.preventDefault();
    const n = Math.round(Math.abs(+f.val));
    if (!n || n > 100) { setErr('1–100'); return; }
    if (f.cat === 'custom' && !f.title.trim()) { setErr(t('required')); return; }
    const c = cats.find((x) => x.id === f.cat);
    const title = f.cat === 'custom' ? { en: f.title.trim(), ml: f.title.trim() } : (c?.title || p.title);
    const next = { ...p, cat: f.cat, title, delta: f.sign * n, reason: f.reason.trim() || null, date: f.date || p.date };
    if (await dispatch({ type: 'POINT_SAVE', p: next })) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`${t('pt_edit')}${s ? ' — ' + tx(s.name) : ''}`}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <Field label={t('activity')}>
          <select className="fld" value={f.cat} onChange={(e) => pick(e.target.value)} aria-label={t('activity')}>
            {cats.map((c) => <option key={c.id} value={c.id}>{tx(c.title)} ({signed(c.points)})</option>)}
            <option value="custom">{t('one_time')}</option>
          </select>
        </Field>
        {f.cat === 'custom' && <Field label={t('one_time_ph')}><input className="fld" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={80} aria-label={t('one_time_ph')} /></Field>}
        <Field label={t('pts')} err={err}>
          <div className="flex gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {[[1, '+'], [-1, '−']].map(([v, l]) => (
                <button key={v} type="button" onClick={() => set('sign', v)} aria-pressed={f.sign === v} aria-label={v > 0 ? t('plus_pts') : t('minus_pts')} className={'w-11 min-h-[36px] rounded-lg font-extrabold ' + (f.sign === v ? (v > 0 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white') : 'text-slate-500')}>{l}</button>
              ))}
            </div>
            <input type="number" inputMode="numeric" min="1" max="100" className="fld !w-28" value={f.val} onChange={(e) => set('val', e.target.value)} aria-label={t('pts')} />
          </div>
        </Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('reason_opt')}><input className="fld" value={f.reason} onChange={(e) => set('reason', e.target.value)} maxLength={120} aria-label={t('reason_opt')} /></Field>
          <Field label={t('date')}><input type="date" className="fld" value={f.date} max={TODAY} onChange={(e) => set('date', e.target.value)} aria-label={t('date')} /></Field>
        </div>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

/* Add / edit / delete point activities (admin & teachers). Old awards keep their own copy of the
   title, so editing or deleting an activity never changes past points. */
export function ActivityManager({ onClose }) {
  const { dispatch, t, tx, lang, toast } = useApp();
  const cats = pointCats();
  const blank = { id: null, en: '', ml: '', group: 'Good Deeds', newGroup: '', sign: 1, val: '5' };
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  const groupsAll = [...new Set([...Object.keys(GROUPS), ...cats.map((c) => c.group).filter(Boolean)])];
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const edit = (c) => setF({ id: c.id, en: c.title?.en || '', ml: c.title?.ml || '', group: c.group || '', newGroup: '', sign: c.points < 0 ? -1 : 1, val: String(Math.abs(c.points)) });
  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.en.trim() && !f.ml.trim()) er.en = t('required');
    const n = Math.round(Math.abs(+f.val));
    if (!n || n > 100) er.val = '1–100';
    const group = f.group === '__new' ? f.newGroup.trim() : f.group;
    if (!group) er.group = t('required');
    setErrs(er);
    if (Object.keys(er).length) return;
    const en = f.en.trim() || f.ml.trim();
    const c = { id: f.id || 'pc_' + uid(), title: { en, ml: f.ml.trim() || en }, group, points: f.sign * n };
    if (await dispatch({ type: 'PCAT_SAVE', c })) { toast(t('saved')); setF(null); }
  };
  const [ask, confirmDialog] = useConfirm();
  const del = (c) => ask(`${t('del')} “${tx(c.title)}”?`, async () => {
    const ok = await dispatch({ type: 'PCAT_DEL', id: c.id });
    if (ok) toast(t('removed'));
    return !!ok;
  }, { note: t('pcat_del_note') });
  const groups = [...new Set(cats.map((c) => c.group || ''))];
  return (
    <Modal open wide onClose={onClose} title={t('manage_activities')}>
      {f ? (
        <form onSubmit={save} className="space-y-3.5" noValidate>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={t('activity_en') + ' *'} err={errs.en}><input className="fld" value={f.en} onChange={(e) => set('en', e.target.value)} placeholder="Sunnah prayer" /></Field>
            <Field label={t('activity_ml')}><input className="fld" value={f.ml} onChange={(e) => set('ml', e.target.value)} placeholder="സുന്നത്ത് നമസ്കാരം" /></Field>
            <Field label={t('group')} err={errs.group}>
              <select className="fld" value={groupsAll.includes(f.group) || !f.group ? f.group : '__new'} onChange={(e) => set('group', e.target.value)}>
                {groupsAll.map((g) => <option key={g} value={g}>{groupName(g, lang)}</option>)}
                <option value="__new">{t('new_group')}</option>
              </select>
            </Field>
            {f.group === '__new' && <Field label={t('new_group')} err={errs.group}><input className="fld" value={f.newGroup} onChange={(e) => set('newGroup', e.target.value)} /></Field>}
            <Field label={t('default_points')} err={errs.val}>
              <div className="flex gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  {[[1, '+'], [-1, '−']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => set('sign', v)} aria-label={v > 0 ? t('plus_pts') : t('minus_pts')} className={'w-11 min-h-[36px] rounded-lg font-extrabold ' + (f.sign === v ? (v > 0 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white') : 'text-slate-500')}>{l}</button>
                  ))}
                </div>
                <input type="number" inputMode="numeric" min="1" max="100" className="fld !w-28" value={f.val} onChange={(e) => set('val', e.target.value)} />
              </div>
            </Field>
          </div>
          <div className="flex gap-2 justify-end"><Btn kind="ghost" on={() => setF(null)}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-between items-center gap-3 flex-wrap">
            <p className="text-sm text-slate-500">{t('activities_help')}</p>
            <Btn on={() => setF(blank)}><Icon n="plus" s={16} />{t('add_activity')}</Btn>
          </div>
          {groups.map((g) => (
            <div key={g}>
              <div className="text-xs font-bold text-slate-500 mb-1">{groupName(g, lang)}</div>
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
                {cats.filter((c) => (c.group || '') === g).map((c) => (
                  <li key={c.id} className="px-3 py-2 flex items-center gap-3">
                    <span className={'w-12 text-center rounded-lg py-1 text-sm font-extrabold tabular-nums ' + (c.points > 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>{signed(c.points)}</span>
                    <span className="flex-1 min-w-0"><span className="block text-sm font-semibold truncate">{tx(c.title)}</span><span className="block text-xs text-slate-500 truncate">{c.title?.en} · {c.title?.ml}</span></span>
                    <button onClick={() => edit(c)} aria-label={t('edit')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>
                    <button onClick={() => del(c)} aria-label={t('del')} title={t('del')} className="h-10 w-10 rounded-xl grid place-items-center text-slate-500 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={16} /></button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!cats.length && <Empty />}
        </div>
      )}
      {confirmDialog}
    </Modal>
  );
}

/* Point history (newest first): activity, + / − points, date, added by.
   Admin & teachers: ✏️ edit and 🗑 delete / undo every entry (totals and ranks update at once),
   and message the parent. Filters (class, search, + / −) for the recent-points feed. */
export function PointsHistory({ sid, limit = 50, showName, filters }) {
  const { state, D, dispatch, t, tx, role, toast, canEdit } = useApp();
  const f = useFmt();
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [more, setMore] = useState(0);
  const [cls, setCls] = useState('all');
  const [q, setQ] = useState('');
  const [sg, setSg] = useState('all');
  const staff = role === 'admin' && canEdit;
  const all = state.points.filter((p) => {
    if (sid && p.sid !== sid) return false;
    if (!filters) return true;
    const s = D.byId[p.sid];
    if (cls !== 'all' && s?.cls !== cls) return false;
    if (sg !== 'all' && (sg === 'plus' ? p.delta < 0 : p.delta > 0)) return false;
    if (q && !(s && tx(s.name).toLowerCase().includes(q.toLowerCase())) && !tx(p.title).toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const list = all.slice(0, limit + more);
  const titleOf = (p) => { const cat = findPointCat(p.cat); return tx(p.title) || (cat ? tx(cat.title) : p.cat); };
  return (
    <div>
      {filters && (
        <div className="flex flex-col lg:flex-row gap-2 lg:items-center mb-3">
          <Seg val={cls} on={setCls} opts={[['all', t('all')], ...classOpts(t)]} />
          <Seg val={sg} on={setSg} opts={[['all', t('all')], ['plus', '+ ' + t('plus_pts')], ['minus', '− ' + t('minus_pts')]]} />
          <input className="fld lg:max-w-xs" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} />
        </div>
      )}
      {!list.length ? <Empty /> : (
        <ul className="divide-y divide-slate-100">
          {list.map((p) => {
            const s = D.byId[p.sid];
            const title = titleOf(p);
            const txt = s && notifText({ kind: 'points', data: { delta: p.delta, cat: p.cat, title: p.title, reason: p.reason, date: p.date } }, { t, tx, f, name: tx(s.name) });
            return (
              <li key={p.id} className="py-2.5 flex items-center gap-3">
                <span className={'w-11 h-10 shrink-0 rounded-xl grid place-items-center font-extrabold text-sm tabular-nums ' + (p.delta > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')}>{signed(p.delta)}</span>
                <span className="flex-1 min-w-0">
                  {showName && s && <span className="block text-sm font-bold text-navy-900 truncate">{tx(s.name)} <span className="font-normal text-slate-500">· {t('cls' + s.cls)}</span></span>}
                  <span className="block text-sm font-medium text-slate-800 truncate">{title}{p.reason && p.reason !== title ? <span className="text-slate-500 font-normal"> · {p.reason}</span> : null}</span>
                  <span className="block text-xs text-slate-500">{f.d(p.date)} · {t('added_by')}: {p.by ? tx(p.by) : '—'}</span>
                </span>
                {staff && s && <WaBtn small phone={s.whatsapp || s.phone} label="" text={notifShareText(txt, t)} />}
                {staff && (
                  <span className="flex gap-1 shrink-0">
                    <button type="button" onClick={() => setEdit(p)} title={t('edit')} aria-label={`${t('edit')} — ${title} ${f.d(p.date)}`} className="w-9 h-9 rounded-xl grid place-items-center text-slate-500 hover:text-navy-700 hover:bg-navy-50"><Icon n="edit" s={15} /></button>
                    <button type="button" onClick={() => setDel(p)} title={t('pt_delete')} aria-label={`${t('pt_delete')} — ${title} ${f.d(p.date)}`} className="w-9 h-9 rounded-xl grid place-items-center text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={15} /></button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {all.length > list.length && <button type="button" onClick={() => setMore(more + 50)} className="w-full min-h-[44px] mt-2 text-sm font-semibold text-navy-600 hover:bg-slate-50 rounded-xl">{t('show_more')} ({all.length - list.length})</button>}
      {edit && <PointEditForm p={edit} onClose={() => setEdit(null)} />}
      {del && (
        <ConfirmDelete title={t('pt_delete')} question={`${t('pt_delete_q')} ${signed(del.delta)} · ${titleOf(del)} · ${f.d(del.date)}${D.byId[del.sid] ? ' · ' + tx(D.byId[del.sid].name) : ''}?`}
          note={t('pt_delete_note')} confirmLabel={t('pt_delete')} onClose={() => setDel(null)}
          onConfirm={async () => { const ok = await dispatch({ type: 'POINT_DEL', id: del.id }); if (ok) toast(t('pt_undone')); return !!ok; }} />
      )}
    </div>
  );
}

/* Full point history of one student, with totals (opens from the points list) */
export function StudentPointLog({ s, onClose }) {
  const { state, t, tx } = useApp();
  const mine = state.points.filter((p) => p.sid === s.id);
  const plus = mine.filter((p) => p.delta > 0).reduce((a, p) => a + p.delta, 0);
  const minus = mine.filter((p) => p.delta < 0).reduce((a, p) => a - p.delta, 0);
  return (
    <Modal open wide onClose={onClose} title={`${t('pt_history')} — ${tx(s.name)} · ${t('cls' + s.cls)}`}>
      <div className="grid grid-cols-3 gap-2 mb-4">
        {[[t('plus_pts'), '+' + plus, 'text-emerald-700'], [t('minus_pts'), '−' + minus, 'text-rose-700'], [t('total'), signed(plus - minus), 'text-navy-900']].map(([k, v, c]) => (
          <div key={k} className="rounded-xl bg-slate-50 px-3 py-2"><div className="text-[11px] font-semibold text-slate-500">{k}</div><div className={'text-lg font-extrabold tabular-nums ' + c}>{v}</div></div>
        ))}
      </div>
      <PointsHistory sid={s.id} limit={200} />
    </Modal>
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
    ...classIds().filter((c) => rows.some((r) => r.s.cls === c)).map((c) => ['c' + c, t('topper') + ' · ' + t('cls' + c), top(c)]),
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
                  <div className={'text-sm ' + (i === 0 ? 'text-navy-100' : 'text-slate-500')}>{t("cls" + r.s.cls)} · <b className="tabular-nums">{signed(r.total)}</b> {t('pts')}</div>
                </div>
              </div>
            ) : <div className={'mt-3 text-sm ' + (i === 0 ? 'text-navy-100' : 'text-slate-400')}>{t('no_points')}</div>}
          </div>
        ))}
      </div>

      <Card c="overflow-hidden">
        <div className="p-4 flex items-center justify-between gap-3 flex-wrap border-b border-slate-100">
          <h3 className="font-bold text-navy-900">{t('ranking')} · {list.length} {t('students_n')}</h3>
          <Seg val={cls} on={setCls} opts={[["all", t("all")], ...classOpts(t)]} />
        </div>
        {shown.length ? (
          <ol className="divide-y divide-slate-100">
            {shown.map((r) => (
              <li key={r.s.id} className={'px-4 py-2.5 flex items-center gap-3 ' + (r.s.id === highlight ? 'bg-amber-50' : '')}>
                <span className={'w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-extrabold ' + (r.rank === 1 ? 'bg-amber-400 text-white' : r.rank === 2 ? 'bg-slate-300 text-slate-800' : r.rank === 3 ? 'bg-orange-300 text-orange-900' : 'bg-slate-100 text-slate-600')}>{r.rank}</span>
                <Avatar name={r.s.name} photo={r.s.photo} size={34} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-sm truncate">{tx(r.s.name)}</span>
                  <span className="block text-xs text-slate-500">{t("cls" + r.s.cls)}{r.plus > 0 && <span className="text-emerald-700"> · +{r.plus}</span>}{r.minus > 0 && <span className="text-rose-700"> · −{r.minus}</span>}</span>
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
      {box(t('rank_month'), mr && (mr.plus || mr.minus) ? '#' + mr.rank : '—', `${t("cls" + s.cls)}${n ? ' · ' + n + ' ' + t('students_n') : ''}`)}
      {box(t('pts_year'), signed(yr?.total || 0), split(yr))}
      {box(t('rank_year'), yr && (yr.plus || yr.minus) ? '#' + yr.rank : '—', `${t("cls" + s.cls)}`)}
    </div>
  );
}

