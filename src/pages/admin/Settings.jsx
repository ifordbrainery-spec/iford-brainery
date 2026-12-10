// Admin → Settings: academic year, attendance & periods, class promotion, classes, admission year,
// subjects and fee categories — no code changes needed.
// Rules: a class with students can't be deleted; a subject with marks / a fee category with payments
// is archived instead of deleted, so old results and receipts keep their names.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Btn, Card, Empty, Field, H, Modal, Seg } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { CURM, FEE_MONTHS } from '../../data/constants.js';
import { MAX_PERIODS, classList, classOpts, subjectStream } from '../../lib/school.js';
import { DEFAULT_PERIODS } from '../../data/constants.js';
import { LiveSwitch } from '../fest/FestSetup.jsx';
import { ConfirmDelete } from '../../components/ConfirmDelete.jsx';
import { money } from '../../lib/utils.js';

const slug = (v) => String(v || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);

function Row({ title, sub, badges, onEdit, onDelete, delLabel, armed }) {
  const { t } = useApp();
  return (
    <li className="py-3 flex items-center gap-3">
      <span className="flex-1 min-w-0">
        <span className="block font-semibold text-slate-800 truncate">{title}</span>
        {sub && <span className="block text-xs text-slate-500 truncate">{sub}</span>}
      </span>
      {badges}
      <button onClick={onEdit} aria-label={t('edit')} title={t('edit')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>
      {onDelete && (
        <button onClick={onDelete} title={delLabel} aria-label={delLabel} className={'h-10 rounded-xl grid place-items-center shrink-0 ' + (armed ? 'px-3 bg-rose-600 text-white text-xs font-semibold' : 'w-10 text-slate-500 hover:text-rose-600 hover:bg-rose-50')}>
          {armed ? t('reset2') : <Icon n="trash" s={16} />}
        </button>
      )}
    </li>
  );
}

// two-tap delete helper
function useArm() {
  const [armed, setArmed] = useState(null);
  const tap = (id, run) => {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? null : a)), 3000); return; }
    setArmed(null); run();
  };
  return [armed, tap];
}

const NameFields = ({ f, set, errs, t }) => (
  <>
    <Field label={t('name_en') + ' *'} err={errs.en}><input className="fld" value={f.en} onChange={(e) => set('en', e.target.value)} /></Field>
    <Field label={t('name_ml')}><input className="fld" value={f.ml} onChange={(e) => set('ml', e.target.value)} /></Field>
  </>
);

/* ---------------- classes ---------------- */
function ClassForm({ c, onClose }) {
  const { state, dispatch, t, toast } = useApp();
  const creating = !c;
  const [f, setF] = useState({ id: c?.id || '', en: c?.name?.en || '', ml: c?.name?.ml || '', sort: String(c?.sort ?? '') });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    const id = creating ? f.id.trim() : c.id;
    const er = {};
    if (!/^[A-Za-z0-9-]{1,12}$/.test(id)) er.id = t('code_rule');
    else if (creating && state.classes.some((x) => x.id === id)) er.id = t('code_taken');
    if (!f.en.trim()) er.en = t('required');
    setErrs(er);
    if (Object.keys(er).length) return;
    const sort = f.sort === '' ? (parseInt(id, 10) || state.classes.length + 1) : +f.sort;
    const done = await dispatch({ type: 'CLASS_SAVE', c: { id, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, sort } });
    if (done) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={creating ? t('add_class') : t('edit_class')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <Field label={t('class_code') + ' *'} err={errs.id}>
          <input className="fld disabled:bg-slate-50" value={f.id} disabled={!creating} placeholder="8" onChange={(e) => set('id', e.target.value)} />
        </Field>
        {creating && <p className="text-xs text-slate-500 -mt-2">{t('class_code_help')}</p>}
        <div className="grid sm:grid-cols-2 gap-3"><NameFields f={f} set={set} errs={errs} t={t} /></div>
        <Field label={t('sort_order')}><input inputMode="numeric" className="fld" value={f.sort} onChange={(e) => set('sort', e.target.value.replace(/\D/g, ''))} /></Field>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

function Classes() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [edit, setEdit] = useState(undefined);
  const [del, setDel] = useState(null);
  const list = classList();
  // what goes with a class (only a class without students can be deleted)
  const parts = (id) => [
    [t('del_apps'), state.applicants.filter((a) => a.cls === id).length],
    [t('del_posts'), state.posts.filter((p) => p.cls === id).length],
    [t('del_tt'), (state.timetable || []).filter((r) => r.cls === id).length],
    [t('del_exam_setup'), (state.exams || []).filter((e) => e.subjects?.[id]?.length).length],
    [t('del_att'), Object.keys(state.attendance).filter((k) => k.split('|')[1] === id).length],
  ];
  return (
    <Card c="p-5">
      <H right={<Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_class')}</Btn>}>{t('classes')}</H>
      <ul className="divide-y divide-slate-100">
        {list.map((c) => {
          const n = state.students.filter((s) => s.cls === c.id).length;
          return (
            <Row key={c.id} title={tx(c.name)} sub={`${t('class_code')}: ${c.id}`} armed={false}
              badges={<Badge k={n ? 'blue' : 'gray'}>{n} {t('students_n')}</Badge>}
              onEdit={() => setEdit(c)} delLabel={`${t('delete_class')} — ${tx(c.name)}`}
              onDelete={() => (n ? toast(t('class_has_students_n').replace('{n}', n)) : setDel(c))} />
          );
        })}
      </ul>
      {!list.length && <Empty />}
      {edit !== undefined && <ClassForm c={edit} onClose={() => setEdit(undefined)} />}
      {del && (
        <ConfirmDelete title={t('delete_class')} question={t('confirm_del_class').replace('{name}', tx(del.name))} details={parts(del.id)}
          note={t('del_class_note')} confirmLabel={t('delete_class')} onClose={() => setDel(null)}
          onConfirm={async () => { const ok = await dispatch({ type: 'CLASS_DEL', id: del.id }); if (ok) toast(t('removed')); return !!ok; }} />
      )}
      <p className="text-xs text-slate-500 mt-3">{t('classes_help')}</p>
    </Card>
  );
}

/* ---------------- admission year ---------------- */
function AdmissionYear() {
  const { state, dispatch, t, toast } = useApp();
  const [y, setY] = useState(String(state.settings.admission_year || ''));
  const ok = /^20\d{2}$/.test(y);
  const save = async () => { if (ok && await dispatch({ type: 'SETTING_SAVE', key: 'admission_year', value: +y })) toast(t('saved')); };
  return (
    <Card c="p-5">
      <H>{t('adm_year')}</H>
      <p className="text-sm text-slate-500 mb-3">{t('adm_year_help')}</p>
      <div className="flex gap-2 items-start">
        <input inputMode="numeric" maxLength={4} className="fld !w-32 text-lg font-bold" value={y} onChange={(e) => setY(e.target.value.replace(/\D/g, ''))} aria-label={t('adm_year')} />
        <Btn on={save} disabled={!ok || +y === +state.settings.admission_year}>{t('save')}</Btn>
      </div>
    </Card>
  );
}

/* ---------------- academic year, attendance mode, periods ---------------- */
const YEAR_RE = /^20\d{2}-\d{2}$/;
export const nextAcademicYear = (y) => { const m = /^(20\d{2})-\d{2}$/.exec(y || ''); return m ? `${+m[1] + 1}-${String((+m[1] + 2) % 100).padStart(2, '0')}` : ''; };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function AcademicSetup() {
  const { state, dispatch, t, toast } = useApp();
  const [y, setY] = useState(state.settings.academic_year || '');
  const [mode, setMode] = useState(state.settings.attendance_mode || 'daily');
  const yOk = YEAR_RE.test(y);
  const save = async () => {
    if (!yOk) return;
    let ok = true;
    if (y !== state.settings.academic_year) ok = (await dispatch({ type: 'SETTING_SAVE', key: 'academic_year', value: y })) && ok;
    if (mode !== state.settings.attendance_mode) ok = (await dispatch({ type: 'SETTING_SAVE', key: 'attendance_mode', value: mode })) && ok;
    if (ok) toast(t('saved'));
  };
  const dirty = y !== (state.settings.academic_year || '') || mode !== (state.settings.attendance_mode || 'daily');
  return (
    <Card c="p-5">
      <H>{t('academic_setup')}</H>
      <div className="space-y-4">
        <Field label={t('academic_year')} err={y && !yOk ? t('year_format') : null}>
          <input className="fld !w-40 text-lg font-bold" value={y} onChange={(e) => setY(e.target.value.trim())} placeholder="2026-27" />
        </Field>
        <p className="text-xs text-slate-500 -mt-2">{t('academic_year_help')}</p>
        <div>
          <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('att_mode_default')}</div>
          <Seg val={mode} on={setMode} opts={[['daily', t('mode_daily')], ['period', t('mode_period')]]} />
          <p className="text-xs text-slate-500 mt-1.5">{t('att_mode_help')}</p>
        </div>
        <div className="flex justify-end"><Btn on={save} disabled={!yOk || !dirty}>{t('save')}</Btn></div>
      </div>
    </Card>
  );
}

/* ---------------- period timings: a default schedule + optional own schedule per class ---------------- */
const listOk = (l) => Array.isArray(l) && l.length >= 1 && l.length <= MAX_PERIODS && l.every((p) => TIME_RE.test(p.start) && TIME_RE.test(p.end) && p.start < p.end);
const copyList = (l) => (l || []).map((p) => ({ start: p.start, end: p.end }));

function PeriodTimes() {
  const { state, dispatch, t, tx, toast } = useApp();
  const classes = classList();
  const savedDefault = state.settings.periods?.length ? state.settings.periods : DEFAULT_PERIODS;
  const savedOwn = state.settings.class_periods || {};
  const [def, setDef] = useState(() => copyList(savedDefault));
  const [own, setOwn] = useState(() => Object.fromEntries(Object.entries(savedOwn).filter(([, l]) => l?.length).map(([c, l]) => [c, copyList(l)])));
  const [target, setTarget] = useState('default');
  const [src, setSrc] = useState('');
  const name = (id) => (id === 'default' ? t('default_timings') : tx(classes.find((c) => c.id === id)?.name) || id);
  const isClass = target !== 'default';
  const custom = isClass && !!own[target];
  const list = target === 'default' ? def : own[target] || def; // a class without its own timings shows the default (read-only)
  const editable = !isClass || custom;
  const setList = (fn) => (target === 'default' ? setDef(fn) : setOwn((o) => ({ ...o, [target]: fn(o[target]) })));
  const setP = (i, k, v) => setList((l) => l.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const addP = () => setList((l) => { const last = l[l.length - 1]; return [...l, { start: last?.end || '09:00', end: last?.end || '09:45' }]; });
  const effective = (id) => (id === 'default' ? def : own[id] || def);
  const copyFrom = () => {
    if (!src) return;
    const l = copyList(effective(src));
    if (target === 'default') setDef(l); else setOwn((o) => ({ ...o, [target]: l }));
    toast(t('copied_from').replace('{x}', name(src)));
  };
  const useDefault = () => setOwn((o) => { const n = { ...o }; delete n[target]; return n; });
  const bad = [['default', def], ...Object.entries(own)].filter(([, l]) => !listOk(l)).map(([id]) => id);
  const dirty = JSON.stringify(def) !== JSON.stringify(copyList(savedDefault))
    || JSON.stringify(own) !== JSON.stringify(Object.fromEntries(Object.entries(savedOwn).filter(([, l]) => l?.length).map(([c, l]) => [c, copyList(l)])));
  const save = async () => {
    if (bad.length) return;
    let ok = true;
    if (JSON.stringify(def) !== JSON.stringify(state.settings.periods)) ok = (await dispatch({ type: 'SETTING_SAVE', key: 'periods', value: def })) && ok;
    if (JSON.stringify(own) !== JSON.stringify(state.settings.class_periods || {})) ok = (await dispatch({ type: 'SETTING_SAVE', key: 'class_periods', value: own })) && ok;
    if (ok) toast(t('saved'));
  };
  const sources = [['default', name('default')], ...classes.filter((c) => c.id !== target).map((c) => [c.id, tx(c.name) + (own[c.id] ? '' : ' (' + t('uses_default') + ')')])].filter(([id]) => id !== target);

  return (
    <Card c="p-5">
      <H>{t('periods_t')}</H>
      <p className="text-sm text-slate-500 -mt-2 mb-3">{t('periods_class_help')}</p>
      <div className="flex flex-wrap gap-1.5 mb-3" role="tablist" aria-label={t('periods_t')}>
        {[['default'], ...classes.map((c) => [c.id])].map(([id]) => (
          <button key={id} role="tab" aria-selected={target === id} onClick={() => { setTarget(id); setSrc(''); }}
            className={'inline-flex items-center gap-1.5 rounded-xl px-3 min-h-[40px] text-sm font-semibold ring-1 ring-inset ' + (target === id ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50')}>
            {name(id)}
            {id !== 'default' && <span className={'text-[10px] font-bold rounded-full px-1.5 py-0.5 ' + (own[id] ? (target === id ? 'bg-white/20' : 'bg-navy-50 text-navy-700') : (target === id ? 'bg-white/10 text-navy-100' : 'bg-slate-100 text-slate-500'))}>{own[id] ? `${own[id].length}P` : t('default_short')}</span>}
            {bad.includes(id) && <i className="w-2 h-2 rounded-full bg-rose-500" />}
          </button>
        ))}
      </div>

      {isClass && !custom && (
        <div className="rounded-xl bg-slate-50 p-3 mb-3 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-600">{t('class_uses_default').replace('{cls}', name(target))}</span>
          <Btn kind="ghost" c="!min-h-[38px]" on={() => setOwn((o) => ({ ...o, [target]: copyList(def) }))}><Icon n="edit" s={15} />{t('set_own_timings')}</Btn>
        </div>
      )}

      {editable && (
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <label className="flex-1 min-w-[11rem]">
            <span className="block text-xs font-semibold text-slate-500 mb-1">{t('copy_from')}</span>
            <select className="fld" value={src} onChange={(e) => setSrc(e.target.value)} aria-label={t('copy_from')}>
              <option value="">—</option>
              {sources.map(([id, lb]) => <option key={id} value={id}>{lb}</option>)}
            </select>
          </label>
          <Btn kind="ghost" on={copyFrom} disabled={!src}><Icon n="copy" s={15} />{t('copy_btn')}</Btn>
        </div>
      )}

      <ol className={'space-y-2 ' + (editable ? '' : 'opacity-60')}>
        {list.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-10 text-sm font-bold text-navy-800">P{i + 1}</span>
            <input type="time" className="fld !w-[8.5rem] !px-2.5" value={p.start} disabled={!editable} onChange={(e) => setP(i, 'start', e.target.value)} aria-label={`P${i + 1} ${t('start_time')}`} />
            <span className="text-slate-400">–</span>
            <input type="time" className="fld !w-[8.5rem] !px-2.5" value={p.end} disabled={!editable} onChange={(e) => setP(i, 'end', e.target.value)} aria-label={`P${i + 1} ${t('end_time')}`} />
            {editable && list.length > 1 && i === list.length - 1 && (
              <button onClick={() => setList((l) => l.slice(0, -1))} className="w-10 h-10 grid place-items-center rounded-xl text-rose-600 hover:bg-rose-50" aria-label={t('remove')}><Icon n="trash" s={16} /></button>
            )}
          </li>
        ))}
      </ol>
      {editable && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {list.length < MAX_PERIODS
            ? <button onClick={addP} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 min-h-[36px]"><Icon n="plus" s={15} />{t('add_period')} (P{list.length + 1})</button>
            : <span className="text-xs text-slate-500">{t('max_periods_reached')}</span>}
          {custom && <button onClick={useDefault} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 min-h-[36px] hover:text-rose-600"><Icon n="refresh" s={14} />{t('use_default_timings')}</button>}
        </div>
      )}
      {!listOk(list) && editable && <p className="text-xs text-rose-600 mt-1">{t('periods_invalid')}</p>}
      <p className="text-xs text-slate-500 mt-2">{t('periods_help')}</p>
      <div className="flex items-center justify-end gap-3 mt-3 flex-wrap">
        {bad.length > 0 && <span className="text-xs text-rose-600">{t('fix_timings_in').replace('{x}', bad.map(name).join(', '))}</span>}
        <Btn on={save} disabled={!!bad.length || !dirty}>{t('save')}</Btn>
      </div>
    </Card>
  );
}

/* ---------------- annual class promotion ---------------- */
function Promote() {
  const { state, dispatch, t, tx, toast } = useApp();
  const cls = classList();
  const counts = Object.fromEntries(cls.map((c) => [c.id, state.students.filter((s) => s.cls === c.id).length]));
  const firstWith = cls.find((c) => counts[c.id])?.id || cls[0]?.id;
  // default: the highest class that has students → next class up, so the top class is promoted first
  const withKids = cls.filter((c) => counts[c.id]);
  const defFrom = withKids[withKids.length - 1]?.id || firstWith;
  const [from, setFrom] = useState(defFrom);
  const nextOf = (id) => { const i = cls.findIndex((c) => c.id === id); return cls[i + 1]?.id || ''; };
  const [to, setTo] = useState(nextOf(defFrom));
  const studs = state.students.filter((s) => s.cls === from).sort((a, b) => a.roll - b.roll);
  const [sel, setSel] = useState(() => new Set(studs.map((s) => s.id)));
  const curYear = state.settings.academic_year || '';
  const [note, setNote] = useState({ en: 'Promoted', ml: 'ക്ലാസ് കയറ്റം' });
  const [bump, setBump] = useState(true);
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const pickFrom = (c) => { setFrom(c); setTo(nextOf(c)); setSel(new Set(state.students.filter((s) => s.cls === c).map((s) => s.id))); setArm(false); };
  const toggle = (id) => setSel((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = studs.length > 0 && studs.every((s) => sel.has(s.id));
  const ids = studs.filter((s) => sel.has(s.id)).map((s) => s.id);
  const err = !to ? t('promote_pick_to') : to === from ? t('promote_same') : !ids.length ? t('promote_none') : null;
  const occupied = to && to !== from ? counts[to] || 0 : 0;
  const ny = nextAcademicYear(curYear);
  const go = async () => {
    if (err || busy) return;
    if (!arm) { setArm(true); setTimeout(() => setArm(false), 4000); return; }
    setBusy(true);
    const ok = await dispatch({ type: 'PROMOTE', ids, to, year: curYear, note, newYear: bump && ny ? ny : null });
    setBusy(false); setArm(false);
    if (ok) toast(t('promoted_n').replace('{n}', ids.length));
  };
  return (
    <Card c="p-5">
      <H>{t('promote_t')}</H>
      <p className="text-sm text-slate-500 mb-4">{t('promote_help')}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label={t('from_class')}>
          <select className="fld" value={from} onChange={(e) => pickFrom(e.target.value)}>
            {classOpts(t).map(([id, lb]) => <option key={id} value={id}>{lb} ({counts[id] || 0})</option>)}
          </select>
        </Field>
        <Field label={t('to_class')}>
          <select className="fld" value={to} onChange={(e) => { setTo(e.target.value); setArm(false); }}>
            <option value="">—</option>
            {classOpts(t).filter(([id]) => id !== from).map(([id, lb]) => <option key={id} value={id}>{lb} ({counts[id] || 0})</option>)}
          </select>
        </Field>
      </div>
      {occupied > 0 && (
        <div className="mt-3 rounded-xl bg-amber-50 text-amber-900 text-sm p-3 flex gap-2"><Icon n="alert" s={16} /><span>{t('promote_occupied').replace('{n}', occupied).replace('{cls}', t('cls' + to))}</span></div>
      )}
      <div className="mt-4 rounded-xl ring-1 ring-slate-200 overflow-hidden">
        <label className="flex items-center gap-3 px-3 py-2.5 bg-slate-50 text-sm font-semibold cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-navy-700" checked={all} onChange={() => setSel(all ? new Set() : new Set(studs.map((s) => s.id)))} disabled={!studs.length} />
          {t('select_all')} <span className="ml-auto text-slate-500 font-normal">{ids.length}/{studs.length}</span>
        </label>
        <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100">
          {studs.map((s) => (
            <li key={s.id}>
              <label className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                <input type="checkbox" className="w-4 h-4 accent-navy-700" checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
                <span className="w-7 text-slate-500 tabular-nums">{s.roll}</span><span className="font-medium">{tx(s.name)}</span>
              </label>
            </li>
          ))}
          {!studs.length && <li className="px-3 py-4 text-sm text-slate-500 text-center">{t('no_students_cls')}</li>}
        </ul>
      </div>
      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        <Field label={t('history_note') + ' (English)'}><input className="fld" value={note.en} onChange={(e) => setNote({ ...note, en: e.target.value })} /></Field>
        <Field label={t('history_note') + ' (മലയാളം)'}><input className="fld" value={note.ml} onChange={(e) => setNote({ ...note, ml: e.target.value })} /></Field>
      </div>
      {ny && (
        <label className="mt-3 flex items-start gap-2.5 text-sm cursor-pointer">
          <input type="checkbox" className="w-4 h-4 mt-0.5 accent-navy-700" checked={bump} onChange={(e) => setBump(e.target.checked)} />
          <span>{t('promote_new_year').replace('{a}', curYear).replace('{b}', ny)}<span className="block text-xs text-slate-500">{t('promote_new_year_help')}</span></span>
        </label>
      )}
      <p className="text-xs text-slate-500 mt-3 flex gap-1.5"><Icon n="alertc" s={14} />{t('promote_order')}</p>
      <div className="mt-4 flex items-center justify-end gap-3 flex-wrap">
        {err && <span className="text-sm text-rose-600">{err}</span>}
        <Btn on={go} disabled={!!err || busy} kind={arm ? 'danger' : 'primary'}>
          <Icon n="arrowR" s={16} />{arm ? t('promote_confirm').replace('{n}', ids.length) : t('promote_btn').replace('{n}', ids.length).replace('{cls}', to ? t('cls' + to) : '…')}
        </Btn>
      </div>
    </Card>
  );
}

/* ---------------- subjects ---------------- */
function SubjectForm({ sj, onClose }) {
  const { state, dispatch, t, toast } = useApp();
  const creating = !sj;
  const [f, setF] = useState({ en: sj?.name?.en || '', ml: sj?.name?.ml || '', stream: subjectStream(sj) });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    if (!f.en.trim()) { setErrs({ en: t('required') }); return; }
    const list = state.settings.subjects || [];
    let next;
    if (creating) {
      let id = slug(f.en) || 'sub'; let i = 2;
      while (list.some((x) => x.id === id)) id = slug(f.en) + '_' + i++;
      next = [...list, { id, stream: f.stream, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() } }];
    } else next = list.map((x) => (x.id === sj.id ? { ...x, stream: f.stream, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, active: true } : x));
    if (await dispatch({ type: 'SETTING_SAVE', key: 'subjects', value: next })) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={creating ? t('add_subject') : t('edit_subject')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <div className="grid sm:grid-cols-2 gap-3"><NameFields f={f} set={set} errs={errs} t={t} /></div>
        <div>
          <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('subject_stream')}</div>
          <Seg val={f.stream} on={(v) => set('stream', v)} opts={[['kitab', t('cat_kitab')], ['school', t('cat_school')], ['both', t('stream_both')]]} />
          <p className="text-xs text-slate-500 mt-1.5">{t('subject_stream_help')}</p>
        </div>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

function Subjects() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [edit, setEdit] = useState(undefined);
  const [armed, tap] = useArm();
  const all = state.settings.subjects || [];
  const used = (id) => Object.values(state.marks).some((ex) => Object.values(ex).some((m) => m[id] != null));
  const remove = (sj) => tap(sj.id, async () => {
    // has marks → archive (hidden from new exams, old results keep the name); otherwise delete
    const next = used(sj.id) ? all.map((x) => (x.id === sj.id ? { ...x, active: false } : x)) : all.filter((x) => x.id !== sj.id);
    if (await dispatch({ type: 'SETTING_SAVE', key: 'subjects', value: next })) toast(used(sj.id) ? t('archived') : t('removed'));
  });
  const restore = async (sj) => { if (await dispatch({ type: 'SETTING_SAVE', key: 'subjects', value: all.map((x) => (x.id === sj.id ? { ...x, active: true } : x)) })) toast(t('saved')); };
  return (
    <Card c="p-5">
      <H right={<Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_subject')}</Btn>}>{t('subjects_t')}</H>
      <ul className="divide-y divide-slate-100">
        {all.map((sj) => (
          <Row key={sj.id} title={tx(sj.name)} sub={sj.name?.ml && sj.name?.en ? `${sj.name.en} · ${sj.name.ml}` : null} armed={armed === sj.id}
            badges={<>
              <Badge k={subjectStream(sj) === 'kitab' ? 'violet' : subjectStream(sj) === 'both' ? 'gray' : 'blue'}>{subjectStream(sj) === 'both' ? t('stream_both') : t('cat_' + subjectStream(sj))}</Badge>
              {sj.active === false && <button onClick={() => restore(sj)} className="text-xs font-semibold text-navy-600 px-2 min-h-[36px]">{t('archived')} · {t('restore')}</button>}
            </>}
            onEdit={() => setEdit(sj)} delLabel={t('del')} onDelete={sj.active === false ? null : () => remove(sj)} />
        ))}
      </ul>
      {!all.length && <Empty />}
      <p className="text-xs text-slate-500 mt-3">{t('subject_help')}</p>
      {edit !== undefined && <SubjectForm sj={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

/* ---------------- fee categories ---------------- */
function FeeForm({ fc, onClose }) {
  const { state, dispatch, t, toast } = useApp();
  const fmt = useFmt();
  const creating = !fc;
  const classes = classList();
  const [f, setF] = useState({
    en: fc?.name?.en || '', ml: fc?.name?.ml || '', kind: fc?.kind || 'monthly', from: fc ? fc.from || FEE_MONTHS[0] : CURM,
    amounts: Object.fromEntries(classes.map((c) => [c.id, String(fc?.amounts?.[c.id] ?? '')])),
  });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    if (!f.en.trim()) { setErrs({ en: t('required') }); return; }
    const amounts = Object.fromEntries(Object.entries(f.amounts).filter(([, v]) => +v > 0).map(([k, v]) => [k, +v]));
    const list = state.settings.fee_categories || [];
    let next;
    if (creating) {
      let id = slug(f.en) || 'fee'; let i = 2;
      while (list.some((x) => x.id === id)) id = slug(f.en) + '_' + i++;
      next = [...list, { id, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, kind: f.kind, amounts, ...(f.kind === 'monthly' ? { from: f.from } : {}) }];
    } else next = list.map((x) => (x.id === fc.id ? { ...x, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, kind: f.kind, amounts, active: true, ...(f.kind === 'monthly' ? { from: f.from } : {}) } : x));
    if (await dispatch({ type: 'SETTING_SAVE', key: 'fee_categories', value: next })) { toast(t('saved')); onClose(); }
  };
  const hasPayments = fc && state.payments.some((p) => (p.cat || 'tuition') === fc.id);
  return (
    <Modal open onClose={onClose} title={creating ? t('add_fee') : t('edit_fee')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <div className="grid sm:grid-cols-2 gap-3"><NameFields f={f} set={set} errs={errs} t={t} /></div>
        <Field label={t('fee_kind')}>
          <div className={hasPayments ? 'pointer-events-none opacity-60' : ''}><Seg val={f.kind} on={(v) => set('kind', v)} opts={[['monthly', t('kind_monthly')], ['once', t('kind_once')]]} /></div>
        </Field>
        {f.kind === 'monthly' && (
          <Field label={t('starts_from')}>
            <select className="fld" value={f.from} onChange={(e) => set('from', e.target.value)}>
              {FEE_MONTHS.map((m) => <option key={m} value={m}>{fmt.m(m)}</option>)}
            </select>
          </Field>
        )}
        <div>
          <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('amount_per_class')}</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {classes.map((c) => (
              <label key={c.id} className="block">
                <span className="block text-xs text-slate-500 mb-1">{t('cls' + c.id)}</span>
                <span className="relative block">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">₹</span>
                  <input inputMode="numeric" className="fld pl-7" value={f.amounts[c.id] ?? ''} placeholder="0" onChange={(e) => set('amounts', { ...f.amounts, [c.id]: e.target.value.replace(/\D/g, '') })} />
                </span>
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">{t('amount_help')}</p>
        </div>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

function FeeCategories() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [edit, setEdit] = useState(undefined);
  const [armed, tap] = useArm();
  const all = state.settings.fee_categories || [];
  const used = (id) => state.payments.some((p) => (p.cat || 'tuition') === id);
  const remove = (fc) => tap(fc.id, async () => {
    const next = used(fc.id) ? all.map((x) => (x.id === fc.id ? { ...x, active: false } : x)) : all.filter((x) => x.id !== fc.id);
    if (await dispatch({ type: 'SETTING_SAVE', key: 'fee_categories', value: next })) toast(used(fc.id) ? t('archived') : t('removed'));
  });
  const restore = async (fc) => { if (await dispatch({ type: 'SETTING_SAVE', key: 'fee_categories', value: all.map((x) => (x.id === fc.id ? { ...x, active: true } : x)) })) toast(t('saved')); };
  return (
    <Card c="p-5">
      <H right={<Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_fee')}</Btn>}>{t('fee_cats')}</H>
      <ul className="divide-y divide-slate-100">
        {all.map((fc) => (
          <Row key={fc.id} title={tx(fc.name)} armed={armed === fc.id}
            sub={classList().filter((c) => fc.amounts?.[c.id]).map((c) => `${t('cls' + c.id)} ${money(fc.amounts[c.id])}`).join(' · ') || '—'}
            badges={fc.active === false
              ? <button onClick={() => restore(fc)} className="text-xs font-semibold text-navy-600 px-2 min-h-[36px]">{t('archived')} · {t('restore')}</button>
              : <Badge k={fc.kind === 'monthly' ? 'blue' : 'yellow'}>{fc.kind === 'monthly' ? t('kind_monthly') : t('kind_once')}</Badge>}
            onEdit={() => setEdit(fc)} delLabel={t('del')} onDelete={fc.active === false ? null : () => remove(fc)} />
        ))}
      </ul>
      {!all.length && <Empty />}
      {edit !== undefined && <FeeForm fc={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

export function Settings() {
  const { state, t } = useApp();
  return (
    <div className="space-y-5">
      <p className="text-slate-500 -mt-3">{t('settings_intro')}</p>
      <Card c="p-5"><H>{t('n_fest')}</H><LiveSwitch /></Card>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <div className="space-y-5"><AcademicSetup key={state.settings.academic_year} /><PeriodTimes /><AdmissionYear /><Classes /></div>
        <div className="space-y-5"><Promote /><Subjects /><FeeCategories /></div>
      </div>
    </div>
  );
}
