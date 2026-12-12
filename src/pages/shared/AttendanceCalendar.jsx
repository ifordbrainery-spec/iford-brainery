// Parents & students: monthly attendance % and a calendar of each day (daily mark, or the periods).
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Card, H, Meter, SBadge } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { timetable } from '../../data/constants.js';
import { periodTime } from '../../lib/school.js';
import { TODAY, isHoliday, pad } from '../../lib/utils.js';
import { dayMark, dayStat } from '../../store/selectors.js';

const DOT = { P: 'bg-emerald-500', A: 'bg-rose-500', L: 'bg-amber-400', E: 'bg-sky-500' };
const CELL = { P: 'bg-emerald-50', A: 'bg-rose-50', L: 'bg-amber-50', E: 'bg-sky-50' };

export function AttCalendar({ sid }) {
  const { state, D, t, lang } = useApp();
  const f = useFmt();
  const s = D.byId[sid];
  const [ym, setYm] = useState(TODAY.slice(0, 7));
  const [sel, setSel] = useState(TODAY);
  const [y, m] = ym.split('-').map(Number);
  const start = (new Date(y, m - 1, 1).getDay() + 1) % 7; // weeks run Saturday → Friday (the weekly holiday)
  const dim = new Date(y, m, 0).getDate();
  const cells = [...Array(start).fill(null), ...Array.from({ length: dim }, (_, i) => `${ym}-${pad(i + 1)}`)];
  const shift = (k) => { const d = new Date(y, m - 1 + k, 1); setYm(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  const minYm = (D.days[0] || TODAY).slice(0, 7);
  const month = D.attStat(sid, ym);
  const year = D.attStat(sid);
  const wk = lang === 'ml' ? ['ശ', 'ഞാ', 'തി', 'ചൊ', 'ബു', 'വ്യാ', 'വെ'] : ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const daily = dayMark(state, sid, s.cls, sel);
  const periodsSel = dayStat(state, sid, s.cls, sel);
  const tt = timetable(s.cls, sel);
  const pctColor = (v) => (v >= 90 ? '#059669' : v >= 75 ? '#d97706' : '#e11d48');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[[t('this_month'), month], [t('year_short'), year]].map(([label, a]) => (
          <div key={label} className="rounded-2xl bg-white border border-slate-200/80 p-4">
            <div className="text-sm text-slate-500 font-medium">{t('att_pct')} · {label}</div>
            <div className="text-[28px] leading-tight font-extrabold text-navy-900 tabular-nums">{a.pct == null ? '—' : a.pct + '%'}</div>
            <div className="mt-2"><Meter pct={a.pct} color={pctColor(a.pct)} /></div>
          </div>
        ))}
        <div className="rounded-2xl bg-white border border-slate-200/80 p-4 col-span-2">
          <div className="text-sm text-slate-500 font-medium mb-2">{t('days_this_month')}</div>
          <div className="flex flex-wrap gap-1.5">
            <Badge k="green">{t('present')} {month.P}</Badge>
            <Badge k="yellow">{t('late_partial')} {month.L}</Badge>
            <Badge k="red">{t('absent')} {month.A}</Badge>
            <Badge k="blue">{t('leave')} {month.E}</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-2">{t('leave_note')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        <Card c="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <button onClick={() => shift(-1)} disabled={ym <= minYm} className="w-11 h-11 grid place-items-center rounded-xl ring-1 ring-slate-200 disabled:opacity-30" aria-label="previous"><Icon n="chevL" /></button>
            <div className="font-bold text-navy-900">{new Date(y, m - 1, 1).toLocaleDateString(f.loc, { month: 'long', year: 'numeric' })}</div>
            <button onClick={() => shift(1)} disabled={ym >= TODAY.slice(0, 7)} className="w-11 h-11 grid place-items-center rounded-xl ring-1 ring-slate-200 disabled:opacity-30" aria-label="next"><Icon n="chevR" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {wk.map((w) => <div key={w} className="text-[11px] font-semibold text-slate-500 pb-1">{w}</div>)}
            {cells.map((d, i) => {
              if (!d) return <div key={'e' + i} />;
              const v = D.dayOf(sid, d);
              const ps = dayStat(state, sid, s.cls, d);
              const hasPeriods = ps.some(Boolean) && !dayMark(state, sid, s.cls, d);
              const sun = isHoliday(d) && !v && !ps.some(Boolean); // Friday, unless a special class was held
              const fut = d > TODAY;
              return (
                <button key={d} disabled={sun || fut} onClick={() => setSel(d)} aria-label={f.d(d) + (v ? ' — ' + t({ P: 'present', A: 'absent', L: 'late_partial', E: 'leave' }[v]) : '')}
                  className={'rounded-lg sm:rounded-xl p-1 sm:p-1.5 min-h-[52px] sm:min-h-[64px] flex flex-col items-center gap-1 ring-1 ring-inset transition ' + (v ? CELL[v] : '') + ' ' + (sel === d ? 'ring-2 ring-navy-600' : 'ring-slate-100 hover:bg-slate-50') + (sun || fut ? ' opacity-40' : '')}>
                  <span className={'text-xs sm:text-sm font-semibold ' + (d === TODAY ? 'text-navy-700' : 'text-slate-700')}>{+d.slice(8)}</span>
                  {!sun && !fut && v && !hasPeriods && <i className={'block w-3 h-3 rounded-full ' + DOT[v]} />}
                  {!sun && !fut && hasPeriods && (
                    <span className={'grid gap-[2px] sm:gap-[3px] ' + (ps.length > 9 ? 'grid-cols-4' : 'grid-cols-3')}>
                      {ps.map((x, j) => <i key={j} className={'block w-[6px] h-[6px] sm:w-2 sm:h-2 rounded-[2px] ' + (x ? DOT[x] : 'bg-slate-200')} />)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-3 mt-4 text-xs text-slate-600">
            {[['P', t('present')], ['L', t('late_partial')], ['A', t('absent')], ['E', t('leave')]].map(([k, l]) => (
              <span key={k} className="inline-flex items-center gap-1.5"><i className={'w-2.5 h-2.5 rounded-sm ' + DOT[k]} />{l}</span>
            ))}
          </div>
        </Card>
        <Card c="p-5 lg:sticky lg:top-24">
          <H>{f.d(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</H>
          {isHoliday(sel) && !daily && !periodsSel.some(Boolean) ? <div className="text-sm text-slate-500">{t('friday_holiday')}</div> : daily ? (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3">
              <span className="flex-1 text-sm font-semibold">{t('full_day')}</span><SBadge st={daily} />
            </div>
          ) : periodsSel.some(Boolean) ? (
            <ul className="space-y-2">
              {periodsSel.map((v, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                  <span className="w-9 h-9 rounded-lg bg-white ring-1 ring-slate-200 grid place-items-center text-xs font-bold text-navy-700">P{i + 1}</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">{tt?.[i] ? t('sub_' + tt[i]) : '—'}</span><span className="block text-xs text-slate-500">{periodTime(i, s.cls)}</span></span>
                  {v ? <SBadge st={v} /> : <Badge>{t('not_marked')}</Badge>}
                </li>
              ))}
            </ul>
          ) : <div className="text-sm text-slate-500">{t('not_marked')}</div>}
        </Card>
      </div>
    </div>
  );
}
