// Printable progress card (one student, or a whole class — one card per page).
// Kitab Exam and School Exam results are printed as two separate tables, each with its own
// totals, percentages, grades and ranks. "Print / Save as PDF" uses the browser's print dialog.
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon.jsx';
import { Avatar, Logo } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { YEAR_END, YEAR_START } from '../data/constants.js';
import { EXAM_CATS, academicYear, examMax, exams } from '../lib/school.js';
import { addrText } from '../lib/students.js';
import { examRows, examSubjects, gradeOf, pointTotals } from '../store/selectors.js';

// one stream's results: subjects × exams, with that stream's own total, %, grade and rank per exam
function StreamTable({ sid, s, cat }) {
  const { state, t, tx } = useApp();
  const exs = exams(cat).filter((e) => Object.keys(state.marks[e.id]?.[sid] || {}).length);
  const subs = [...new Set(exs.flatMap((e) => examSubjects(state, e.id, s.cls)))];
  const res = Object.fromEntries(exs.map((e) => [e.id, examRows(state, e.id, s.cls).find((r) => r.s.id === sid)]));
  const cell = 'border border-slate-300 px-2 py-1.5';
  return (
    <section className="mt-3 pc-avoid break-inside-avoid">
      <h3 className={'font-extrabold text-[14px] mb-1.5 px-2 py-1 rounded-md inline-block ' + (cat === 'kitab' ? 'bg-violet-100 text-violet-900' : 'bg-navy-100 text-navy-900')}>{t('results_' + cat)}</h3>
      {exs.length ? (
        <table className="w-full border-collapse text-center">
          <thead>
            <tr className={cat === 'kitab' ? 'bg-violet-50' : 'bg-navy-50'}>
              <th className={cell + ' text-left'}>{t('subject')}</th>
              {exs.map((e) => <th key={e.id} className={cell}>{tx(e.name)}</th>)}
            </tr>
          </thead>
          <tbody>
            {subs.map((k) => (
              <tr key={k}>
                <td className={cell + ' text-left font-semibold'}>{t('sub_' + k)}</td>
                {exs.map((e) => {
                  const v = state.marks[e.id]?.[sid]?.[k];
                  const max = examMax(e, s.cls, k);
                  return <td key={e.id} className={cell + ' tabular-nums'}>{v == null || v === '' ? '—' : <>{v}<span className="text-slate-400">/{max}</span> <span className="text-[11px] text-slate-500">({gradeOf(v / max * 100)})</span></>}</td>;
                })}
              </tr>
            ))}
            {[[t('total'), (r) => (r ? `${r.total}/${r.maxTotal}` : '—')], ['%', (r) => (r?.pct == null ? '—' : r.pct.toFixed(1))], [t('grade'), (r) => r?.grade || '—'], [t('rank'), (r) => (r?.rank ? `${r.rank} / ${state.students.filter((x) => x.cls === s.cls).length}` : '—')]].map(([label, fn]) => (
              <tr key={label} className="bg-slate-50 font-bold">
                <td className={cell + ' text-left'}>{label}</td>
                {exs.map((e) => <td key={e.id} className={cell + ' tabular-nums'}>{fn(res[e.id])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="py-3 text-slate-500">{t('no_marks')}</p>}
    </section>
  );
}

function Card({ sid, only }) {
  const { state, D, t, tx } = useApp();
  const f = useFmt();
  const s = D.byId[sid];
  if (!s) return null;
  const att = D.attStat(sid);
  const pts = pointTotals(state.points.filter((p) => p.sid === sid), YEAR_START, YEAR_END)[sid];
  const remarks = state.remarks.filter((r) => r.sid === sid).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);

  return (
    <article className="pc-card bg-white rounded-2xl shadow-xl mx-auto mb-6 p-6 sm:p-8 max-w-[820px] text-[13px] text-slate-900">
      <header className="flex items-center gap-4 border-b-2 border-navy-800 pb-3">
        <Logo s={52} />
        <div className="flex-1 min-w-0">
          <div className="text-lg font-extrabold text-navy-900 leading-tight">{t('app')}</div>
          <div className="text-slate-600">{t('progress_card')} · {t('academic_year')} {academicYear()}</div>
        </div>
      </header>

      <section className="flex gap-4 py-3 items-start">
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 flex-1 min-w-0">
          {[[t('name'), tx(s.name)], [t('cls'), t('cls' + s.cls)], [t('roll'), s.roll], [t('adm_no'), s.adm_no || '—'], [t('dob'), s.dob ? f.d(s.dob) : '—'], [t('father'), tx(s.father) || '—']].map(([k, v]) => (
            <div key={k} className="flex gap-2"><span className="text-slate-500 w-28 shrink-0">{k}</span><b className="min-w-0 break-words">{v}</b></div>
          ))}
          <div className="col-span-2 flex gap-2"><span className="text-slate-500 w-28 shrink-0">{t('address')}</span><span className="min-w-0">{addrText(s, tx) || '—'}</span></div>
        </div>
        {/* passport-style photo (initials when there is none) */}
        <div className="pc-photo shrink-0 rounded-xl ring-1 ring-slate-300 p-1 bg-white"><Avatar name={s.name} photo={s.photo} size={92} square /></div>
      </section>

      {/* Kitab and School results: two separate tables */}
      {EXAM_CATS.filter((c) => !only || only === c).map((c) => <StreamTable key={c} sid={sid} s={s} cat={c} />)}

      <section className="grid grid-cols-2 gap-4 mt-4">
        <div className="rounded-xl ring-1 ring-slate-200 p-3">
          <div className="font-bold text-navy-800 mb-1">{t('n_att')}</div>
          <div><b className="text-lg">{att.pct == null ? '—' : att.pct + '%'}</b> <span className="text-slate-600">· {t('present')} {att.P + att.L} · {t('absent')} {att.A} · {t('leave')} {att.E} ({t('days_word')})</span></div>
        </div>
        <div className="rounded-xl ring-1 ring-slate-200 p-3">
          <div className="font-bold text-navy-800 mb-1">{t('n_ppoints')}</div>
          <div><b className="text-lg">{pts ? (pts.total > 0 ? '+' : '') + pts.total : 0}</b> <span className="text-slate-600">· +{pts?.plus || 0} / −{pts?.minus || 0}</span></div>
        </div>
      </section>

      {remarks.length > 0 && (
        <section className="mt-3 rounded-xl ring-1 ring-slate-200 p-3">
          <div className="font-bold text-navy-800 mb-1">{t('remarks')}</div>
          {remarks.map((r) => <p key={r.id} className="text-slate-700">“{tx(r.text)}” <span className="text-slate-500">— {tx(r.by)}, {f.d(r.date)}</span></p>)}
        </section>
      )}

      <footer className="grid grid-cols-3 gap-6 mt-12 text-center text-slate-600">
        {[t('class_teacher'), t('rk_principal'), t('parent_sign')].map((x) => <div key={x} className="border-t border-slate-400 pt-1.5">{x}</div>)}
      </footer>
    </article>
  );
}

export function ProgressCards({ sids, onClose }) {
  const { t } = useApp();
  const [only, setOnly] = useState(''); // '' = both streams, or 'kitab' / 'school'
  const print = () => { try { window.print(); } catch (e) { /* printing not available here */ } };
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('progress_card')} className="print-overlay fixed inset-0 z-[80] bg-slate-200/95 overflow-y-auto p-3 sm:p-6">
      <div className="no-print sticky top-0 z-10 max-w-[820px] mx-auto mb-4 flex items-center justify-between gap-2 rounded-2xl bg-white shadow p-2.5">
        <span className="font-bold text-navy-900 px-2">{t('progress_card')}{sids.length > 1 ? ` · ${sids.length}` : ''}</span>
        <span className="flex gap-2 flex-wrap justify-end items-center">
          <select className="fld !w-auto !min-h-[44px] text-sm" value={only} onChange={(e) => setOnly(e.target.value)} aria-label={t('pc_streams')}>
            <option value="">{t('pc_both')}</option>
            {EXAM_CATS.map((c) => <option key={c} value={c}>{t('cat_' + c)}</option>)}
          </select>
          <button onClick={print} className="inline-flex items-center gap-2 rounded-xl bg-navy-700 text-white font-semibold px-4 min-h-[44px]"><Icon n="printer" s={16} />{t('print_pdf')}</button>
          <button onClick={onClose} aria-label={t('close')} className="w-11 h-11 grid place-items-center rounded-xl ring-1 ring-slate-200"><Icon n="x" /></button>
        </span>
      </div>
      {sids.map((id) => <Card key={id} sid={id} only={only} />)}
    </div>,
    document.body,
  );
}

// primary = filled navy button (the main action on the page); small = compact button for table rows
export function ProgressCardButton({ sids, label, primary, small, title }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  if (!sids.length) return null;
  const cls = small
    ? 'inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200 bg-white px-2.5 min-h-[36px] text-xs font-semibold text-navy-700 hover:bg-navy-50 whitespace-nowrap'
    : primary
      ? 'inline-flex items-center gap-2 rounded-xl bg-navy-700 text-white px-4 min-h-[44px] text-sm font-semibold hover:bg-navy-800'
      : 'inline-flex items-center gap-2 rounded-xl ring-1 ring-slate-200 bg-white px-4 min-h-[44px] text-sm font-semibold text-navy-700 hover:bg-slate-50';
  return (
    <>
      <button onClick={() => setOpen(true)} className={cls} title={title} aria-label={title}>
        <Icon n="printer" s={small ? 14 : 16} />{label || t('pc_view_print')}
      </button>
      {open && <ProgressCards sids={sids} onClose={() => setOpen(false)} />}
    </>
  );
}
