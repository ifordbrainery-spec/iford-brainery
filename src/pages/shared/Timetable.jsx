// Weekly timetable per class (Mon–Sat × periods). Admin/teachers can edit; everyone else views.
// Period times are set in Settings.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Btn, Card, Empty, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { classOpts, firstClass, periodCount, periodRange, periodTime, subjects, timetableFor } from '../../lib/school.js';
import { TODAY, parseD } from '../../lib/utils.js';

const DAYS = [1, 2, 3, 4, 5, 6];
const dayName = (wd, loc, style = 'short') => new Date(2026, 10, 1 + wd).toLocaleDateString(loc, { weekday: style }); // 2 Nov 2026 is a Monday

export function Timetable({ sid }) {
  const { state, D, dispatch, t, lang, toast, canEdit, scope } = useApp();
  // a teacher with assigned subjects fills only free periods or their own subjects; other cells stay locked
  const mySubs = scope?.subjects || null;
  const mine = (sub) => !mySubs || !sub || mySubs.includes(sub);
  const loc = lang === 'ml' ? 'ml-IN' : 'en-IN';
  const fixed = sid ? D.byId[sid]?.cls : null;
  const [pick, setPick] = useState(() => firstClass(state.students));
  const cls = fixed || pick;
  const n = periodCount(cls);
  const rows = timetableFor(cls);
  const cellOf = (wd, p) => rows.find((r) => r.wd === wd && r.p === p);
  const [edit, setEdit] = useState(null); // draft: { 'wd|p': { sub, teacher } }
  const todayWd = parseD(TODAY).getDay();
  const [day, setDay] = useState(todayWd >= 1 && todayWd <= 6 ? todayWd : 1);

  const startEdit = () => setEdit(Object.fromEntries(DAYS.flatMap((wd) => Array.from({ length: n }, (_, i) => {
    const c = cellOf(wd, i + 1);
    return [`${wd}|${i + 1}`, { sub: c?.sub || '', teacher: c?.teacher || '' }];
  }))));
  const setCell = (k, field, v) => setEdit((o) => ({ ...o, [k]: { ...o[k], [field]: v } }));
  const save = async () => {
    const out = Object.entries(edit).filter(([, v]) => v.sub || v.teacher.trim()).map(([k, v]) => {
      const [wd, p] = k.split('|').map(Number);
      return { cls, wd, p, sub: v.sub || null, teacher: v.teacher.trim() || null };
    });
    if (await dispatch({ type: 'TT_SAVE', cls, rows: out })) { toast(t('saved')); setEdit(null); }
  };

  const Cell = ({ wd, p }) => {
    const k = `${wd}|${p}`;
    if (edit) {
      const saved = cellOf(wd, p)?.sub;
      if (!mine(saved)) {
        return <div title={t('not_your_subject')} className="rounded-lg bg-slate-50 px-2 py-1.5 text-sm text-slate-500"><Icon n="lock" s={12} /> {t('sub_' + saved)}{cellOf(wd, p)?.teacher ? <div className="text-xs">{cellOf(wd, p).teacher}</div> : null}</div>;
      }
      return (
        <div className="space-y-1">
          <select className="fld !min-h-[36px] !py-1 text-sm" value={edit[k].sub} onChange={(e) => setCell(k, 'sub', e.target.value)} aria-label={`${dayName(wd, loc)} P${p}`}>
            <option value="">—</option>
            {subjects().filter((sj) => !mySubs || mySubs.includes(sj)).map((sj) => <option key={sj} value={sj}>{t('sub_' + sj)}</option>)}
          </select>
          <input className="fld !min-h-[34px] !py-1 text-xs" placeholder={t('teacher')} value={edit[k].teacher} onChange={(e) => setCell(k, 'teacher', e.target.value)} />
        </div>
      );
    }
    const c = cellOf(wd, p);
    return c?.sub ? (
      <div><div className="font-semibold text-slate-800 leading-tight">{t('sub_' + c.sub)}</div>{c.teacher && <div className="text-xs text-slate-500">{c.teacher}</div>}</div>
    ) : <span className="text-slate-300">—</span>;
  };

  return (
    <div className="space-y-4">
      <Card c="p-4 flex flex-wrap items-end justify-between gap-3">
        {!fixed ? (
          <div><div className="text-xs font-semibold text-slate-500 mb-1.5">{t('cls')}</div><Seg val={cls} on={(c) => { setPick(c); setEdit(null); }} opts={classOpts(t)} /></div>
        ) : <div className="font-bold text-navy-900">{t('cls' + cls)}</div>}
        {canEdit && !fixed && (edit ? (
          <div className="flex gap-2"><Btn kind="ghost" on={() => setEdit(null)}>{t('cancel')}</Btn><Btn on={save}><Icon n="check" s={16} />{t('save')}</Btn></div>
        ) : <Btn kind="ghost" on={startEdit}><Icon n="edit" s={16} />{t('edit_timetable')}</Btn>)}
      </Card>

      {!rows.length && !edit ? (
        <Card c="p-6 text-center"><Empty /><p className="text-sm text-slate-500">{t('no_timetable')}</p></Card>
      ) : (
        <>
          {/* phones: one day at a time (not while editing) */}
          {!edit && (
            <div className="md:hidden space-y-3">
              <Seg val={day} on={setDay} opts={DAYS.map((wd) => [wd, dayName(wd, loc)])} />
              <Card c="p-3">
                <ol className="space-y-2">
                  {Array.from({ length: n }, (_, i) => (
                    <li key={i} className={'grid grid-cols-[4.2rem_1fr] items-center gap-3 rounded-xl px-3 py-2.5 ' + (day === todayWd ? 'bg-navy-50/60' : 'bg-slate-50')}>
                      <span className="leading-tight"><b className="block text-navy-800 tabular-nums">{periodTime(i, cls) || 'P' + (i + 1)}</b><span className="text-[11px] text-slate-500">{t('period')} {i + 1}</span></span>
                      <Cell wd={day} p={i + 1} />
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          )}
          <Card c={'overflow-hidden ' + (edit ? '' : 'hidden md:block')}>
            <div className="scroll">
              <table className="w-full text-sm min-w-[760px] table-fixed">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="w-24 px-3 py-3 text-left font-semibold">{t('period')}</th>
                    {DAYS.map((wd) => <th key={wd} className={'px-3 py-3 text-left font-semibold ' + (wd === todayWd ? 'text-navy-700' : '')}>{dayName(wd, loc, 'long')}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: n }, (_, i) => (
                    <tr key={i} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-2.5"><b className="block tabular-nums text-navy-800">P{i + 1}</b><span className="text-xs text-slate-500 tabular-nums">{periodRange(i, cls)}</span></td>
                      {DAYS.map((wd) => <td key={wd} className={'px-2 py-2 ' + (wd === todayWd && !edit ? 'bg-navy-50/40' : '')}><Cell wd={wd} p={i + 1} /></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
