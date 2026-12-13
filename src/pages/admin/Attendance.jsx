// Attendance marking (admin & teachers).
//   Daily mode:       one mark per student per day — Present / Absent / Leave (saved as period 0)
//   Period-wise mode: each period — Present / Late / Absent / Leave
// The default mode is set in Settings; teachers can switch for a particular day.
// Working days: Saturday – Thursday (Sunday included). Friday is the weekly holiday: the page shows a
// notice instead, and an admin can switch on "Special class today" for a Friday when one is held.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty, H, Modal, Seg, WaBtn } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { timetable } from '../../data/constants.js';
import { absMsg } from '../../lib/messages.js';
import { attendanceMode, classOpts, firstClass, periodCount, periodTime } from '../../lib/school.js';
import { TODAY, isHoliday } from '../../lib/utils.js';
import { waNumber } from '../../lib/students.js';

const STYLE = { P: 'bg-emerald-600', L: 'bg-amber-500', A: 'bg-rose-600', E: 'bg-sky-600' };
const SHORT = { en: { P: 'P', L: 'L', A: 'A', E: 'LV' }, ml: { P: 'ഹാ', L: 'ലേ', A: 'ആ', E: 'ലീ' } };
const KEY = { P: 'present', L: 'late', A: 'absent', E: 'leave' };

export function Attendance() {
  const { state, dispatch, t, tx, lang, toast, canEdit, canManage } = useApp();
  const f = useFmt();
  const [cls, setCls] = useState(() => firstClass(state.students));
  const n = periodCount(cls); // this class's own number of periods (Settings → Period times)
  const [date, setDate] = useState(TODAY);
  const [mode, setMode] = useState(attendanceMode());
  const [pick, setP] = useState(() => {
    const c0 = firstClass(state.students);
    for (let i = 1; i <= periodCount(c0); i++) if (!state.attendance[`${TODAY}|${c0}|${i}`]) return i;
    return 1;
  });
  const p = Math.min(pick, n); // a class with fewer periods never shows a missing period
  const period = mode === 'daily' ? 0 : p;
  const key = `${date}|${cls}|${period}`;
  const rec = state.attendance[key] || {};
  const studs = state.students.filter((s) => s.cls === cls).sort((a, b) => a.roll - b.roll);
  const tt = timetable(cls, date);
  const holiday = isHoliday(date); // Friday
  const [special, setSpecial] = useState({}); // admin override: { 'date|cls': true } for a Friday special class
  const recorded = Object.keys(state.attendance).some((k) => k.startsWith(`${date}|${cls}|`));
  const closed = holiday && !recorded && !special[`${date}|${cls}`];
  const [clearing, setClearing] = useState(false); // "clear / reset this day" dialog
  const dayCount = Object.entries(state.attendance).filter(([k]) => k.startsWith(`${date}|${cls}|`)).reduce((a, [, r]) => a + Object.keys(r).length, 0);
  const periodCountMarked = Object.keys(rec).length;
  const codes = mode === 'daily' ? ['P', 'A', 'E'] : ['P', 'L', 'A', 'E'];
  const c = { P: 0, A: 0, L: 0, E: 0 };
  studs.forEach((s) => rec[s.id] && c[rec[s.id]]++);
  const unmarked = studs.length - c.P - c.A - c.L - c.E;
  const absent = studs.filter((s) => rec[s.id] === 'A');
  const where = mode === 'daily' ? t('full_day') : `${t('period')} ${p}`;
  const listTxt = `${t('absentees')} — ${t('cls' + cls)}, ${where}, ${f.d(date)}\n` + absent.map((s) => `${s.roll}. ${tx(s.name)} — ${waNumber(s)}`).join('\n');
  const copy = () => { try { navigator.clipboard.writeText(listTxt).then(() => toast(t('copied')), () => {}); } catch (e) { /* ignore */ } };

  return (
    <div className="space-y-4">
      <Card c="p-4 grid gap-3 md:grid-cols-[auto_auto_auto_1fr] items-end">
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t('cls')}</div>
          <Seg val={cls} on={setCls} opts={classOpts(t)} />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t('date')}</div>
          <input type="date" className="fld" value={date} max={TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t('att_mode')}</div>
          <Seg val={mode} on={setMode} opts={[['daily', t('mode_daily')], ['period', t('mode_period')]]} />
        </div>
        {mode === 'period' && (
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500 mb-1.5">{t('period')}</div>
            <div className="flex gap-1.5 overflow-x-auto noscroll md:flex-wrap md:overflow-visible">
              {Array.from({ length: n }, (_, k) => k + 1).map((i) => {
                const done = !!state.attendance[`${date}|${cls}|${i}`];
                return (
                  <button key={i} onClick={() => setP(i)} className={'shrink-0 min-w-[64px] min-h-[44px] rounded-xl px-2 text-sm font-semibold ring-1 ring-inset relative ' + (p === i ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white ring-slate-200 text-slate-700')}>
                    <span className="block leading-tight">P{i}</span>
                    <span className={'block text-[10px] leading-tight tabular-nums ' + (p === i ? 'text-white' : 'text-navy-700')}>{periodTime(i - 1, cls)}</span>
                    <span className={'block text-[10px] leading-tight ' + (p === i ? 'text-navy-100' : 'text-slate-400')}>{tt?.[i - 1] ? t('sub_' + tt[i - 1]).slice(0, lang === 'ml' ? 5 : 4) : ''}</span>
                    {done && <i className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      {holiday && !closed && (
        <div className="rounded-xl bg-amber-50 text-amber-900 px-4 py-2.5 text-sm flex flex-wrap items-center gap-2">
          <Icon n="calendar" s={16} /><b>{t('friday_special_on')}</b><span className="text-amber-800">· {t('friday_holiday')}</span>
          {canManage && !recorded && <button type="button" className="ml-auto underline font-semibold" onClick={() => setSpecial((o) => ({ ...o, [`${date}|${cls}`]: false }))}>{t('cancel')}</button>}
        </div>
      )}
      {closed ? (
        <Card c="p-6 text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 grid place-items-center"><Icon n="calendar" s={24} /></div>
          <div className="text-lg font-bold text-navy-900">{t('friday_holiday')}</div>
          <p className="text-sm text-slate-500">{t('friday_holiday_note')}</p>
          {canManage && (
            <div className="pt-2">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-navy-800 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 accent-navy-700" checked={false} onChange={() => setSpecial((o) => ({ ...o, [`${date}|${cls}`]: true }))} />
                {t('friday_special')}
              </label>
              <p className="text-xs text-slate-500 mt-1">{t('friday_special_help')}</p>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
          <Card c="overflow-hidden">
            <div className="p-4 flex flex-wrap items-center gap-2 justify-between border-b border-slate-100">
              <div className="flex gap-1.5 flex-wrap">
                <Badge k="green">{t('present')} {c.P}</Badge>
                {mode === 'period' && <Badge k="yellow">{t('late')} {c.L}</Badge>}
                <Badge k="red">{t('absent')} {c.A}</Badge>
                <Badge k="blue">{t('leave')} {c.E}</Badge>
                {unmarked > 0 && <Badge>{t('not_marked')} {unmarked}</Badge>}
              </div>
              {canEdit && (
                <span className="flex gap-2 flex-wrap">
                  <Btn kind="ghost" c="!min-h-[38px]" on={() => { dispatch({ type: 'ATT_ALL', key, sids: studs.filter((s) => !rec[s.id]).map((s) => s.id), val: 'P' }); toast(t('saved')); }}>
                    <Icon n="check" s={16} />{t('mark_all')}
                  </Btn>
                  {recorded && (
                    <Btn kind="ghost" c="!min-h-[38px] !text-rose-700" on={() => setClearing(true)}>
                      <Icon n="trash" s={16} />{t('att_clear')}
                    </Btn>
                  )}
                </span>
              )}
            </div>
            <div className="px-4 py-2 text-xs text-slate-500 bg-slate-50 flex items-center gap-1.5">
              <Icon n="clock" s={13} />
              {mode === 'daily' ? t('full_day') : `${tt?.[p - 1] ? t('sub_' + tt[p - 1]) + ' · ' : ''}${periodTime(p - 1, cls)}`} · {t('auto')}
            </div>
            <ul className="divide-y divide-slate-100">
              {studs.map((s) => {
                const v = rec[s.id];
                return (
                  <li key={s.id} className="px-4 py-2.5 flex items-center gap-3">
                    <span className="w-6 text-xs text-slate-400 tabular-nums">{s.roll}</span>
                    <span className="hidden sm:block"><Avatar name={s.name} photo={s.photo} size={34} /></span>
                    <span className="flex-1 min-w-0 font-medium text-sm truncate">{tx(s.name)}</span>
                    <div className="flex gap-1">
                      {codes.map((k) => (
                        <button key={k} aria-label={t(KEY[k])} title={t(KEY[k])} disabled={!canEdit}
                          onClick={() => dispatch({ type: 'ATT', key, sid: s.id, val: v === k ? null : k })}
                          className={'w-11 h-10 rounded-lg text-sm font-bold transition disabled:cursor-default ' + (v === k ? STYLE[k] + ' text-white shadow-sm' : 'bg-slate-100 text-slate-500 hover:bg-slate-200')}>
                          {SHORT[lang][k]}
                        </button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
            {!studs.length && <Empty />}
          </Card>
          {clearing && (
            <Modal open onClose={() => setClearing(false)} title={t('att_clear')}>
              <div className="space-y-4">
                <p className="text-[15px] font-semibold text-navy-900">{t('att_clear_q')} {t('cls' + cls)} · {f.d(date)}</p>
                <div className="grid gap-2">
                  {mode === 'period' && periodCountMarked > 0 && (
                    <Btn kind="ghost" c="justify-start" on={async () => { if (await dispatch({ type: 'ATT_CLEAR', date, cls, period })) toast(t('att_cleared')); setClearing(false); }}>
                      <Icon n="trash" s={16} />{t('att_clear_period')} P{p} ({periodCountMarked})
                    </Btn>
                  )}
                  <Btn kind="delete" c="justify-start" on={async () => { if (await dispatch({ type: 'ATT_CLEAR', date, cls, period: null })) toast(t('att_cleared')); setClearing(false); }}>
                    <Icon n="trash" s={16} />{t('att_clear_day')} ({dayCount})
                  </Btn>
                </div>
                <p className="text-xs text-slate-500">{t('att_clear_note')}</p>
                <div className="flex justify-end"><Btn kind="ghost" on={() => setClearing(false)}>{t('cancel')}</Btn></div>
              </div>
            </Modal>
          )}
          <Card c="p-4 lg:sticky lg:top-24">
            <H right={<Badge k={absent.length ? 'red' : 'green'}>{absent.length}</Badge>}>{t('absentees')}</H>
            {absent.length ? (
              <>
                <ul className="space-y-2.5">
                  {absent.map((s) => (
                    <li key={s.id} className="flex items-center gap-2">
                      <span className="flex-1 min-w-0"><span className="block text-sm font-semibold truncate">{tx(s.name)}</span><span className="block text-xs text-slate-500">{waNumber(s)}</span></span>
                      {canEdit && <WaBtn small phone={waNumber(s)} label={t('wa')} text={absMsg(lang, s, date, mode === 'daily' ? [0] : [p], f)} />}
                    </li>
                  ))}
                </ul>
                <button onClick={copy} className="mt-4 w-full min-h-[44px] rounded-xl ring-1 ring-slate-200 text-sm font-semibold text-navy-700 hover:bg-slate-50 inline-flex items-center justify-center gap-2"><Icon n="copy" s={15} />{t('wa_all')}</button>
              </>
            ) : <Empty />}
          </Card>
        </div>
      )}
    </div>
  );
}
