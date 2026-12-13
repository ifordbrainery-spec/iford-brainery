// Create / edit / delete exams; per class choose the subjects and max marks.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Badge, Btn, Field, Modal, Seg } from './ui.jsx';
import { useConfirm } from './ConfirmDelete.jsx';
import { useApp, useFmt } from '../context.js';
import { EXAM_CATS, EXAM_TYPES, academicYear, allExams, classList, examCat, examGroup, subjectList, subjectListFor } from '../lib/school.js';
import { T } from '../lib/i18n.js';
import { uid } from '../lib/utils.js';

// stored name for a main exam type, in both languages, exactly as in the translation table
const typeName = (type) => ({ en: T['et_' + type]?.[1] || type, ml: T['et_' + type]?.[0] || type });
// next default name for a periodic exam: "Unit Test 3", "Monthly Examination 2"
const periodicName = (type, n) => (type === 'unit' ? { en: `Unit Test ${n}`, ml: `യൂണിറ്റ് ടെസ്റ്റ് ${n}` } : { en: `Monthly Examination ${n}`, ml: `മന്ത്ലി എക്സാമിനേഷൻ ${n}` });

// type picker for a stream: kitab = plain list; school = Main Exams / Other Exams
export function ExamTypeOptions({ cat, withOther }) {
  const { t } = useApp();
  const other = withOther ? <option value="other">{t('et_other')}</option> : null; // older exams that fit no type
  if (cat === 'kitab') return <>{EXAM_TYPES.kitab.map((x) => <option key={x.id} value={x.id}>{t('et_' + x.id)}</option>)}{other}</>;
  return ['main', 'other'].map((g) => (
    <optgroup key={g} label={t('eg_' + g)}>
      {EXAM_TYPES.school.filter((x) => x.group === g).map((x) => <option key={x.id} value={x.id}>{t('et_' + x.id)}</option>)}
      {g === 'other' && other}
    </optgroup>
  ));
}

function ExamForm({ exam, cat0, onDone }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const creating = !exam;
  const classes = classList();
  const locked = !!exam && Object.keys(state.marks[exam.id] || {}).length > 0; // stream can't change once marks exist
  const [cat, setCat] = useState(exam ? examCat(exam) : cat0 || 'school');
  const subs = subjectListFor(cat);
  const allSubs = subjectList();
  const yearOf = (y) => allExams().filter((e) => e.id !== exam?.id && (e.year || '') === y);
  const defaultName = (c, type, y) => (EXAM_TYPES[c].find((x) => x.id === type)?.periodic
    ? periodicName(type, yearOf(y).filter((e) => examCat(e) === c && e.type === type).length + 1)
    : typeName(type));
  const firstType = (c) => EXAM_TYPES[c][0].id;
  const initType = exam ? (exam.type && (exam.type === 'other' || EXAM_TYPES[examCat(exam)].some((x) => x.id === exam.type)) ? exam.type : 'other') : firstType(cat);
  const [f, setF] = useState(() => {
    const year = exam?.year || academicYear();
    const nm = exam?.name || defaultName(cat, initType, year);
    return {
      type: initType, en: nm.en || '', ml: nm.ml || '', date: exam?.date || '', end: exam?.end || '',
      year, max: String(exam?.max ?? 100), named: !!exam, // named = the admin typed/kept their own name
      // setup[cls][sub] = max marks as text ('' = not in this exam)
      setup: Object.fromEntries(classes.map((c) => {
        const cur = exam?.subjects?.[c.id];
        return [c.id, Object.fromEntries(allSubs.map((s) => [s.id, cur ? String(cur.find((x) => x.sub === s.id)?.max ?? '') : String(exam?.max ?? (EXAM_TYPES[cat].find((x) => x.id === initType)?.periodic ? 50 : 100))]))];
      })),
    };
  });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const pickType = (c, type) => setF((o) => {
    const nm = defaultName(c, type, o.year);
    return { ...o, type, ...(o.named ? {} : { en: nm.en, ml: nm.ml }) };
  });
  const pickCat = (c) => { setCat(c); pickType(c, firstType(c)); };
  const setMax = (c, s, v) => setF((o) => ({ ...o, setup: { ...o.setup, [c]: { ...o.setup[c], [s]: v.replace(/\D/g, '').slice(0, 3) } } }));
  const fillAll = (c, v) => setF((o) => ({ ...o, setup: { ...o.setup, [c]: { ...o.setup[c], ...Object.fromEntries(subs.map((s) => [s.id, v])) } } }));

  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.en.trim() && !f.ml.trim()) er.en = t('required');
    if (f.end && f.date && f.end < f.date) er.end = t('end_before_start');
    if (!/^\d{4}-\d{2}$/.test(f.year)) er.year = '2026-27';
    const info = EXAM_TYPES[cat].find((x) => x.id === f.type);
    if (info && !info.periodic && yearOf(f.year).some((x) => examCat(x) === cat && x.type === f.type)) er.type = t('exam_type_taken').replace('{x}', t('et_' + f.type)).replace('{y}', f.year);
    setErrs(er);
    if (Object.keys(er).length) return;
    const streamSubs = new Set(subs.map((s) => s.id));
    const subjects = Object.fromEntries(Object.entries(f.setup).map(([c, m]) => [c, Object.entries(m).filter(([sub, v]) => streamSubs.has(sub) && +v > 0).map(([sub, v]) => ({ sub, max: +v }))]).filter(([, l]) => l.length));
    const en = f.en.trim() || f.ml.trim();
    const rec = { ...(exam || {}), id: exam?.id || 'ex_' + uid(), cat, type: f.type, name: { en, ml: f.ml.trim() || en }, date: f.date || null, end: f.end || null, year: f.year, max: +f.max || 100, subjects };
    if (await dispatch({ type: 'EXAM_SAVE', e: rec })) { toast(t('saved')); onDone(); }
  };

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <div>
        <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('exam_category')}</div>
        {locked ? <Badge k={cat === 'kitab' ? 'violet' : 'blue'}>{t('cat_' + cat)}</Badge> : <Seg val={cat} on={pickCat} opts={EXAM_CATS.map((c) => [c, t('cat_' + c)])} />}
        {locked && <p className="text-xs text-slate-500 mt-1">{t('exam_cat_locked')}</p>}
      </div>
      <Field label={t('exam_type')} err={errs.type}>
        <select className="fld" value={f.type} onChange={(e) => pickType(cat, e.target.value)}><ExamTypeOptions cat={cat} withOther={exam?.type === 'other' || !exam?.type} /></select>
      </Field>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label={t('exam_name_en') + ' *'} err={errs.en}><input className="fld" value={f.en} onChange={(e) => { set('en', e.target.value); set('named', true); }} /></Field>
        <Field label={t('exam_name_ml')}><input className="fld" value={f.ml} onChange={(e) => { set('ml', e.target.value); set('named', true); }} /></Field>
        <Field label={t('start_date')}><input type="date" className="fld" value={f.date} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label={t('end_date')} err={errs.end}><input type="date" className="fld" value={f.end} onChange={(e) => set('end', e.target.value)} /></Field>
        <Field label={t('academic_year')} err={errs.year}><input className="fld" value={f.year} onChange={(e) => set('year', e.target.value)} placeholder="2026-27" /></Field>
      </div>
      <div>
        <div className="text-sm font-bold text-navy-800 mb-1">{t('subjects_max')} · {t('cat_' + cat)}</div>
        <p className="text-xs text-slate-500 mb-2">{t('subjects_max_help')} {t('stream_subjects_help')}</p>
        {!subs.length && <p className="text-sm text-amber-700 mb-2">{t('no_stream_subjects')}</p>}
        <div className="space-y-3">
          {classes.map((c) => (
            <div key={c.id} className="rounded-xl ring-1 ring-slate-200 p-3">
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <span className="font-semibold text-sm">{tx(c.name)}</span>
                <span className="flex gap-1.5">
                  {['50', '100'].map((v) => <button key={v} type="button" onClick={() => fillAll(c.id, v)} className="text-xs font-semibold rounded-lg ring-1 ring-slate-200 px-2.5 min-h-[32px] hover:bg-slate-50">{t('all_word')} {v}</button>)}
                  <button type="button" onClick={() => fillAll(c.id, '')} className="text-xs font-semibold rounded-lg ring-1 ring-slate-200 px-2.5 min-h-[32px] hover:bg-slate-50">{t('none_word')}</button>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {subs.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <span className="flex-1 min-w-0 text-sm truncate">{tx(s.name)}</span>
                    <input inputMode="numeric" className="w-16 h-9 text-center rounded-lg border border-slate-200 bg-white tabular-nums" value={f.setup[c.id][s.id] ?? ''} placeholder="—" aria-label={`${tx(c.name)} ${tx(s.name)} ${t('max')}`} onChange={(e) => setMax(c.id, s.id, e.target.value)} />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-2 justify-end sticky bottom-0 bg-white pt-3 border-t border-slate-100">
        <Btn kind="ghost" on={onDone}>{t('cancel')}</Btn><Btn type="submit">{creating ? t('add_exam') : t('save')}</Btn>
      </div>
    </form>
  );
}

export function ExamManager({ onClose, cat: cat0 }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const f = useFmt();
  const [edit, setEdit] = useState(undefined);
  const [cat, setCat] = useState(cat0 || 'school');
  const list = allExams().filter((e) => examCat(e) === cat)
    .sort((a, b) => String(b.year).localeCompare(String(a.year)) || String(a.date || '').localeCompare(String(b.date || '')));
  const hasMarks = (id) => Object.keys(state.marks[id] || {}).length > 0;
  const [ask, confirmDialog] = useConfirm();
  // an exam that has marks can be deleted too: the dialog says how many marks go with it
  const del = (e) => ask(`${t('del')} “${tx(e.name)}”?`, async () => {
    const ok = await dispatch({ type: 'EXAM_DEL', id: e.id });
    if (ok) toast(t('removed'));
    return !!ok;
  }, { title: t('del_exam_t'), details: [[t('del_marks'), Object.values(state.marks[e.id] || {}).reduce((n, m) => n + Object.keys(m).length, 0)]] });
  const groups = cat === 'kitab' ? [['kitab', null]] : [['main', t('eg_main')], ['other', t('eg_other')]];
  return (
    <Modal open wide onClose={onClose} title={edit === undefined ? t('manage_exams') : edit ? t('edit_exam') : t('add_exam')}>
      {edit !== undefined ? <ExamForm exam={edit} cat0={cat} onDone={() => setEdit(undefined)} /> : (
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2 flex-wrap">
            <Seg val={cat} on={setCat} opts={EXAM_CATS.map((c) => [c, t('cat_' + c)])} />
            <Btn on={() => setEdit(null)}><Icon n="plus" s={16} />{t('add_exam')}</Btn>
          </div>
          {groups.map(([g, label]) => {
            const l = list.filter((e) => examGroup(e) === g);
            if (!l.length && g !== 'kitab' && g !== 'main') return null;
            return (
              <div key={g}>
                {label && <div className="text-xs font-bold tracking-wide text-slate-500 uppercase mb-1.5 mt-2">{label}</div>}
                <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
                  {l.map((e) => {
                    const n = Object.values(e.subjects || {}).reduce((a, x) => a + x.length, 0);
                    return (
                      <li key={e.id} className="px-3 py-2.5 flex items-center gap-3">
                        <span className="flex-1 min-w-0">
                          <span className="block font-semibold text-sm truncate">{tx(e.name)}</span>
                          <span className="block text-xs text-slate-500">{e.type ? t('et_' + e.type) + ' · ' : ''}{e.date ? f.d(e.date) : '—'}{e.end ? ' – ' + f.d(e.end) : ''} · {e.year}{n ? ` · ${Object.keys(e.subjects).length} ${t('classes').toLowerCase()}` : ''}</span>
                        </span>
                        {hasMarks(e.id) && <Badge k="green">{t('marks')}</Badge>}
                        <button onClick={() => setEdit(e)} aria-label={`${t('edit')} — ${tx(e.name)}`} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>
                        <button onClick={() => del(e)} title={t('del')} aria-label={`${t('del')} — ${tx(e.name)}`} className="h-10 w-10 rounded-xl grid place-items-center text-slate-500 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={16} /></button>
                      </li>
                    );
                  })}
                  {!l.length && <li className="px-3 py-3 text-sm text-slate-500">—</li>}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      {confirmDialog}
    </Modal>
  );
}
