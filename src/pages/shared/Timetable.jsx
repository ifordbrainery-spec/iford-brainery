// Weekly timetable per class: Saturday – Thursday (Friday is the weekly holiday) × up to 12 periods.
// Admin/teachers can edit; everyone else views. Period times are set in Settings.
// Each cell: a subject (all Kitab and School subjects from Settings) and a teacher from the Teachers list.
import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Btn, Card, Empty, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { classOpts, firstClass, periodCount, periodRange, periodTime, subjectList, subjectStream, timetableFor } from '../../lib/school.js';
import { TODAY, WORK_DAYS, parseD } from '../../lib/utils.js';
import { UsersService } from '../../services/usersService.js';

const DAYS = WORK_DAYS; // Saturday, Sunday, Monday, Tuesday, Wednesday, Thursday
const dayName = (wd, loc, style = 'short') => new Date(2026, 10, 1 + wd).toLocaleDateString(loc, { weekday: style }); // 1 Nov 2026 is a Sunday (wd 0)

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
  const [day, setDay] = useState(DAYS.includes(todayWd) ? todayWd : DAYS[0]);
  const [teachers, setTeachers] = useState(null); // names from the Teachers list (loaded when editing starts)
  useEffect(() => {
    if (!edit || teachers) return;
    let on = true;
    UsersService.teacherNames().then((r) => on && setTeachers([...new Set((r || []).map((x) => (x.full_name || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))), () => on && setTeachers([]));
    return () => { on = false; };
  }, [edit, teachers]);
  // every configured subject, grouped: School (and "both") first, then Kitab
  const subRows = subjectList().filter((sj) => !mySubs || mySubs.includes(sj.id));
  const subOpts = subRows.map((sj) => sj.id);
  const subGroups = [['tt_school_subjects', subRows.filter((sj) => subjectStream(sj) !== 'kitab')], ['tt_kitab_subjects', subRows.filter((sj) => subjectStream(sj) === 'kitab')]]
    .map(([g, l]) => [g, l.map((sj) => sj.id)]).filter(([, l]) => l.length);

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
            {subGroups.map(([g, l]) => <optgroup key={g} label={t(g)}>{l.map((sj) => <option key={sj} value={sj}>{t('sub_' + sj)}</option>)}</optgroup>)}
            {edit[k].sub && !subOpts.includes(edit[k].sub) && <option value={edit[k].sub}>{t('sub_' + edit[k].sub)}</option>}
          </select>
          <select className="fld !min-h-[34px] !py-1 text-xs" value={edit[k].teacher} onChange={(e) => setCell(k, 'teacher', e.target.value)} aria-label={`${dayName(wd, loc)} P${p} — ${t('teacher')}`}>
            <option value="">{teachers ? '— ' + t('pick_teacher') : t('loading')}</option>
            {(teachers || []).map((n) => <option key={n} value={n}>{n}</option>)}
            {edit[k].teacher && teachers && !teachers.includes(edit[k].teacher) && <option value={edit[k].teacher}>{edit[k].teacher} {t('teacher_not_listed')}</option>}
          </select>
          {(edit[k].sub || edit[k].teacher) && (
            <button type="button" onClick={() => setEdit((o) => ({ ...o, [k]: { sub: '', teacher: '' } }))} aria-label={`${t('tt_clear_slot')} — ${dayName(wd, loc)} P${p}`}
              className="w-full min-h-[28px] rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center gap-1"><Icon n="x" s={12} />{t('tt_clear_slot')}</button>
          )}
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
      {edit && teachers && !teachers.length && <Card c="p-3 text-sm text-amber-800 bg-amber-50">{t('no_teachers_yet')}</Card>}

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
