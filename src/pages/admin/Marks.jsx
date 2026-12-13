// Marks entry (admin & teachers): pick Kitab or School exam, then class + exam, type marks;
// total, %, grade and rank update live (each exam on its own — the two streams are never mixed).
// "Manage exams" creates exams and sets the subjects and max marks for each class.
import { useState } from 'react';
import { ExamManager } from '../../components/ExamManager.jsx';
import { useConfirm } from '../../components/ConfirmDelete.jsx';
import { Icon } from '../../components/Icon.jsx';
import { ProgressCardButton } from '../../components/ProgressCard.jsx';
import { Badge, Card, Empty, Seg } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { EXAM_CATS, classOpts, examCat, examGroup, examMax, examSetup, exams, findExam, firstClass, subjects } from '../../lib/school.js';
import { TODAY, clamp } from '../../lib/utils.js';
import { examRows, examSubjects, subjAvg } from '../../store/selectors.js';

export function Marks() {
  const { state, dispatch, t, tx, canEdit, scope, toast } = useApp();
  const mine = (sub) => !scope?.subjects || scope.subjects.includes(sub); // a teacher's own subjects (empty = all)
  const f = useFmt();
  const latest = [...exams()].reverse().find((x) => x.date && x.date <= TODAY);
  const [cat, setCat] = useState(() => examCat(latest)); // stream of the latest exam that has started
  const list = exams(cat);
  const [cls, setCls] = useState(() => firstClass(state.students));
  // default: the latest exam that has started
  // (falls back to that default when the picked exam is deleted or belongs to another academic year)
  const [pick, setEx] = useState(null);
  const ex = list.some((x) => x.id === pick) ? pick : ([...list].reverse().find((x) => x.date && x.date <= TODAY) || list[0])?.id || null;
  const [manage, setManage] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  // 🗑 clear one student's marks in this exam (a teacher: only their own subjects)
  const clearMarks = (r) => {
    const own = Object.keys(r.sm).filter((k) => r.sm[k] !== '' && r.sm[k] != null);
    const all = own.every((k) => mine(k));
    const n = own.filter((k) => mine(k)).length;
    ask(`${t('marks_clear_q')} ${tx(r.s.name)} · ${tx(findExam(ex)?.name)}?`, async () => {
      const ok = all ? await dispatch({ type: 'MARK_CLEAR', exam: ex, sid: r.s.id })
        : (await Promise.all(own.filter((k) => mine(k)).map((k) => dispatch({ type: 'MARK', exam: ex, sid: r.s.id, sub: k, val: '' })))).every(Boolean);
      if (ok) toast(t('removed'));
      return !!ok;
    }, { title: t('marks_clear'), details: [[t('del_marks'), n]] });
  };
  const e = findExam(ex);
  const catSeg = (
    <Card c="p-3 flex flex-wrap items-center gap-3">
      <span className="text-xs font-bold text-slate-500">{t('exam_category')}</span>
      <Seg val={cat} on={setCat} opts={EXAM_CATS.map((c) => [c, t('cat_' + c)])} />
    </Card>
  );
  if (!e) {
    return (
      <div className="space-y-4">
        {catSeg}
        <Card c="p-6 text-center space-y-3">
          <Empty />
          <p className="text-sm text-slate-500">{t('no_exams_cat').replace('{x}', t('cat_' + cat))}</p>
          {canEdit && <button onClick={() => setManage(true)} className="font-semibold text-navy-600">{t('manage_exams')}</button>}
          {manage && <ExamManager cat={cat} onClose={() => setManage(false)} />}
        </Card>
      </div>
    );
  }
  const setup = examSetup(e, cls);
  const rows = examRows(state, ex, cls);
  // subjects set up for this class; if none, subjects already used + today's subject list
  const subs = setup.length ? setup.map((x) => x.sub) : [...new Set([...examSubjects(state, ex, cls), ...subjects(cat)])];
  const avg = subs.map((k) => subjAvg(state, ex, cls, k));
  const studentIds = rows.map((r) => r.s.id);

  return (
    <div className="space-y-4">
      {catSeg}
      <Card c="p-4 flex flex-col lg:flex-row gap-3 lg:items-end">
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t('cls')}</div>
          <Seg val={cls} on={setCls} opts={classOpts(t)} />
        </div>
        <div className="flex-1 lg:max-w-sm">
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t('exam')} · {t('cat_' + cat)}</div>
          <select className="fld" value={ex} onChange={(ev) => setEx(ev.target.value)} aria-label={t('exam')}>
            {(cat === 'school' ? [['main', t('eg_main')], ['other', t('eg_other')]] : [['kitab', null]]).map(([g, label]) => {
              const opts = list.filter((x) => examGroup(x) === g).map((x) => <option key={x.id} value={x.id}>{tx(x.name)}{x.date ? ' · ' + f.d(x.date, { day: 'numeric', month: 'short' }) : ''}</option>);
              return label ? (opts.length ? <optgroup key={g} label={label}>{opts}</optgroup> : null) : opts;
            })}
          </select>
        </div>
        <div className="flex gap-2 flex-wrap">
          {canEdit && <button onClick={() => setManage(true)} className="inline-flex items-center gap-2 rounded-xl ring-1 ring-slate-200 bg-white px-4 min-h-[44px] text-sm font-semibold text-navy-700 hover:bg-slate-50"><Icon n="edit" s={15} />{t('manage_exams')}</button>}
          <ProgressCardButton sids={studentIds} label={t('progress_cards_class')} />
        </div>
      </Card>
      {!setup.length && <p className="text-xs text-slate-500 -mt-2">{t('no_exam_setup')}</p>}
      <Card c="overflow-hidden">
        <div className="scroll">
          <table className="w-full text-sm min-w-[760px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-3 font-semibold text-left">{t('roll')}</th>
                <th className="px-3 py-3 font-semibold text-left">{t('name')}</th>
                {subs.map((k) => (
                  <th key={k} className="px-2 py-3 font-semibold text-center whitespace-nowrap">
                    {t('sub_' + k)}<span className="block text-[11px] font-normal text-slate-400">/{examMax(e, cls, k)}</span>
                  </th>
                ))}
                {[t('total'), '%', t('grade'), t('rank')].map((h) => <th key={h} className="px-3 py-3 font-semibold text-center whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.s.id} className="border-t border-slate-100 hover:bg-navy-50/40">
                  <td className="px-3 py-1.5 text-slate-400 tabular-nums">{r.s.roll}</td>
                  <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                    <div className="flex items-center justify-between gap-3">
                      <span>{tx(r.s.name)}</span>
                      <span className="flex items-center gap-1">
                        <ProgressCardButton small sids={[r.s.id]} label={t('progress_card')} title={`${t('progress_card')} — ${tx(r.s.name)} (${t('view_print')})`} />
                        {canEdit && Object.keys(r.sm).some((k) => mine(k) && r.sm[k] !== '' && r.sm[k] != null) && (
                          <button type="button" onClick={() => clearMarks(r)} title={t('marks_clear')} aria-label={`${t('marks_clear')} — ${tx(r.s.name)}`} className="w-8 h-8 rounded-lg grid place-items-center text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={14} /></button>
                        )}
                      </span>
                    </div>
                  </td>
                  {subs.map((k) => {
                    const max = examMax(e, cls, k);
                    const v = r.sm[k];
                    const low = v != null && v !== '' && v / max < 0.4;
                    return (
                      <td key={k} className="px-1.5 py-1.5 text-center">
                        <input type="number" inputMode="numeric" min="0" max={max} value={v ?? ''} disabled={!canEdit || !mine(k)} title={canEdit && !mine(k) ? t('not_your_subject') : undefined} aria-label={`${tx(r.s.name)} — ${t('sub_' + k)}`}
                          onChange={(ev) => { const x = ev.target.value; dispatch({ type: 'MARK', exam: ex, sid: r.s.id, sub: k, val: x === '' ? '' : clamp(Math.round(+x), 0, max) }); }}
                          className={'w-16 h-10 text-center rounded-lg border tabular-nums disabled:bg-slate-50 ' + (low ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200')} />
                      </td>
                    );
                  })}
                  <td className="px-3 text-center font-semibold tabular-nums whitespace-nowrap">{r.total || '—'}<span className="text-slate-400 font-normal">/{r.maxTotal}</span></td>
                  <td className="px-3 text-center tabular-nums">{r.pct == null ? '—' : r.pct.toFixed(1)}</td>
                  <td className="px-3 text-center"><Badge k={r.pct == null ? 'gray' : r.pct >= 60 ? 'green' : r.pct >= 40 ? 'yellow' : 'red'}>{r.grade}</Badge></td>
                  <td className="px-3 text-center font-bold text-navy-800">{r.rank ?? '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 text-slate-600">
              <tr>
                <td className="px-3 py-3" colSpan="2">{t('class_avg')}</td>
                {avg.map((a, i) => <td key={i} className="text-center font-semibold tabular-nums">{a == null ? '—' : Math.round(a) + '%'}</td>)}
                <td colSpan="4" />
              </tr>
            </tfoot>
          </table>
        </div>
        {!rows.length && <Empty />}
      </Card>
      <p className="text-xs text-slate-500">{t('grade')}: A+ ≥90 · A ≥80 · B+ ≥70 · B ≥60 · C+ ≥50 · C ≥40 · D+ ≥30</p>
      {manage && <ExamManager cat={cat} onClose={() => setManage(false)} />}
      {confirmDialog}
    </div>
  );
}
