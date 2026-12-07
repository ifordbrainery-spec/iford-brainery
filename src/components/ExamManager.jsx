// Create / edit / delete exams; per class choose the subjects and max marks.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Badge, Btn, Empty, Field, Modal } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { academicYear, allExams, classList, subjectList } from '../lib/school.js';
import { uid } from '../lib/utils.js';

function ExamForm({ exam, onDone }) {
  const { dispatch, t, tx, toast } = useApp();
  const creating = !exam;
  const classes = classList();
  const subs = subjectList();
  const [f, setF] = useState({
    en: exam?.name?.en || '', ml: exam?.name?.ml || '', date: exam?.date || '', end: exam?.end || '',
    year: exam?.year || academicYear(), max: String(exam?.max ?? 100),
    // setup[cls][sub] = max marks as text ('' = not in this exam)
    setup: Object.fromEntries(classes.map((c) => {
      const cur = exam?.subjects?.[c.id];
      return [c.id, Object.fromEntries(subs.map((s) => [s.id, cur ? String(cur.find((x) => x.sub === s.id)?.max ?? '') : String(exam?.max ?? 100)]))];
    })),
  });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const setMax = (c, s, v) => setF((o) => ({ ...o, setup: { ...o.setup, [c]: { ...o.setup[c], [s]: v.replace(/\D/g, '').slice(0, 3) } } }));
  const fillAll = (c, v) => setF((o) => ({ ...o, setup: { ...o.setup, [c]: Object.fromEntries(subs.map((s) => [s.id, v])) } }));

  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.en.trim() && !f.ml.trim()) er.en = t('required');
    if (f.end && f.date && f.end < f.date) er.end = t('end_before_start');
    if (!/^\d{4}-\d{2}$/.test(f.year)) er.year = '2026-27';
    setErrs(er);
    if (Object.keys(er).length) return;
    const subjects = Object.fromEntries(Object.entries(f.setup).map(([c, m]) => [c, Object.entries(m).filter(([, v]) => +v > 0).map(([sub, v]) => ({ sub, max: +v }))]).filter(([, l]) => l.length));
    const en = f.en.trim() || f.ml.trim();
    const rec = { ...(exam || {}), id: exam?.id || 'ex_' + uid(), name: { en, ml: f.ml.trim() || en }, date: f.date || null, end: f.end || null, year: f.year, max: +f.max || 100, subjects };
    if (await dispatch({ type: 'EXAM_SAVE', e: rec })) { toast(t('saved')); onDone(); }
  };

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label={t('exam_name_en') + ' *'} err={errs.en}><input className="fld" value={f.en} onChange={(e) => set('en', e.target.value)} placeholder="Second Term Exam" /></Field>
        <Field label={t('exam_name_ml')}><input className="fld" value={f.ml} onChange={(e) => set('ml', e.target.value)} placeholder="രണ്ടാം പാദവാർഷിക പരീക്ഷ" /></Field>
        <Field label={t('start_date')}><input type="date" className="fld" value={f.date} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label={t('end_date')} err={errs.end}><input type="date" className="fld" value={f.end} onChange={(e) => set('end', e.target.value)} /></Field>
        <Field label={t('academic_year')} err={errs.year}><input className="fld" value={f.year} onChange={(e) => set('year', e.target.value)} placeholder="2026-27" /></Field>
      </div>
      <div>
        <div className="text-sm font-bold text-navy-800 mb-1">{t('subjects_max')}</div>
        <p className="text-xs text-slate-500 mb-2">{t('subjects_max_help')}</p>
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
                    <input inputMode="numeric" className="w-16 h-9 text-center rounded-lg border border-slate-200 bg-white tabular-nums" value={f.setup[c.id][s.id]} placeholder="—" aria-label={`${tx(c.name)} ${tx(s.name)} ${t('max')}`} onChange={(e) => setMax(c.id, s.id, e.target.value)} />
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

export function ExamManager({ onClose }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const f = useFmt();
  const [edit, setEdit] = useState(undefined);
  const [armed, setArmed] = useState(null);
  const list = [...allExams()].sort((a, b) => String(b.year).localeCompare(String(a.year)) || String(a.date || '').localeCompare(String(b.date || '')));
  const hasMarks = (id) => Object.keys(state.marks[id] || {}).length > 0;
  const del = async (e) => {
    if (hasMarks(e.id)) { toast(t('exam_has_marks')); return; }
    if (armed !== e.id) { setArmed(e.id); setTimeout(() => setArmed((a) => (a === e.id ? null : a)), 3000); return; }
    setArmed(null);
    if (await dispatch({ type: 'EXAM_DEL', id: e.id })) toast(t('removed'));
  };
  return (
    <Modal open wide onClose={onClose} title={edit === undefined ? t('manage_exams') : edit ? t('edit_exam') : t('add_exam')}>
      {edit !== undefined ? <ExamForm exam={edit} onDone={() => setEdit(undefined)} /> : (
        <div className="space-y-3">
          <div className="flex justify-end"><Btn on={() => setEdit(null)}><Icon n="plus" s={16} />{t('add_exam')}</Btn></div>
          <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
            {list.map((e) => {
              const n = Object.values(e.subjects || {}).reduce((a, l) => a + l.length, 0);
              return (
                <li key={e.id} className="px-3 py-2.5 flex items-center gap-3">
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-sm truncate">{tx(e.name)}</span>
                    <span className="block text-xs text-slate-500">{e.date ? f.d(e.date) : '—'}{e.end ? ' – ' + f.d(e.end) : ''} · {e.year}{n ? ` · ${Object.keys(e.subjects).length} ${t('classes').toLowerCase()}` : ''}</span>
                  </span>
                  {hasMarks(e.id) && <Badge k="green">{t('marks')}</Badge>}
                  <button onClick={() => setEdit(e)} aria-label={t('edit')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>
                  <button onClick={() => del(e)} title={t('del')} aria-label={t('del')} className={'h-10 rounded-xl grid place-items-center ' + (armed === e.id ? 'px-3 bg-rose-600 text-white text-xs font-semibold' : 'w-10 text-slate-500 hover:text-rose-600 hover:bg-rose-50')}>{armed === e.id ? t('reset2') : <Icon n="trash" s={16} />}</button>
                </li>
              );
            })}
          </ul>
          {!list.length && <Empty />}
        </div>
      )}
    </Modal>
  );
}
