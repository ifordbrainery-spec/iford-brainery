import { classIds, classOpts, firstClass } from '../../lib/school.js';
// Teachers: quick +/- points per student, the automatic leaderboard, and recent entries.
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Card, Empty, H, Seg } from '../../components/ui.jsx';
import { ActivityManager, Leaderboard, PointsHistory, PointsPanel, StudentPointLog, signed } from '../../components/points.jsx';
import { useApp } from '../../context.js';
import { CURM, YEAR_END, YEAR_START } from '../../data/constants.js';
import { monthRange, pointTotals } from '../../store/selectors.js';

export function Points() {
  const { state, t, tx } = useApp();
  const [tab, setTab] = useState('quick');
  const [cls, setCls] = useState(() => firstClass(state.students));
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [manage, setManage] = useState(false);
  const [log, setLog] = useState(null);
  const [mf, mt] = monthRange(CURM);
  const month = useMemo(() => pointTotals(state.points, mf, mt), [state.points, mf, mt]);
  const year = useMemo(() => pointTotals(state.points, YEAR_START, YEAR_END), [state.points]);
  const list = state.students
    .filter((s) => s.cls === cls && (!q || tx(s.name).toLowerCase().includes(q.toLowerCase()) || String(s.roll) === q.trim()))
    .sort((a, b) => a.roll - b.roll);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Seg val={tab} on={setTab} opts={[['quick', t('quick_pts')], ['board', t('ranking')], ['recent', t('recent_pts')]]} />
        <button onClick={() => setManage(true)} className="inline-flex items-center gap-2 rounded-xl ring-1 ring-slate-200 bg-white px-4 min-h-[44px] text-sm font-semibold text-navy-700 hover:bg-slate-50"><Icon n="edit" s={15} />{t('manage_activities')}</button>
      </div>
      {manage && <ActivityManager onClose={() => setManage(false)} />}
      {log && <StudentPointLog s={log} onClose={() => setLog(null)} />}

      {tab === 'quick' && (
        <Card c="overflow-hidden">
          <div className="p-4 flex flex-col sm:flex-row gap-3 sm:items-center border-b border-slate-100">
            <Seg val={cls} on={(c) => { setCls(c); setOpen(null); }} opts={classOpts(t)} />
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" /></span>
              <input className="fld pl-10" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div className="px-4 py-2 text-xs text-slate-500 bg-slate-50 flex items-center gap-1.5"><Icon n="trophy" s={13} />{t('quick_help')}</div>
          <ul className="divide-y divide-slate-100">
            {list.map((s) => {
              const m = month[s.id]?.total || 0;
              const y = year[s.id]?.total || 0;
              const isOpen = open === s.id;
              return (
                <li key={s.id} className={isOpen ? 'bg-navy-50/40' : ''}>
                  <button onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen} className="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50">
                    <span className="w-6 text-xs text-slate-400 tabular-nums">{s.roll}</span>
                    <Avatar name={s.name} photo={s.photo} size={36} />
                    <span className="flex-1 min-w-0 font-semibold text-sm truncate">{tx(s.name)}</span>
                    <span className="text-right leading-tight">
                      <span className={'block font-extrabold tabular-nums ' + (m < 0 ? 'text-rose-700' : 'text-navy-900')}>{signed(m)}</span>
                      <span className="block text-[11px] text-slate-500 whitespace-nowrap">{t('this_month')} · {t('year_short')} {signed(y)}</span>
                    </span>
                    <span className={'w-9 h-9 rounded-xl grid place-items-center transition ' + (isOpen ? 'bg-navy-700 text-white rotate-45' : 'bg-slate-100 text-navy-700')}><Icon n="plus" s={18} /></span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 space-y-4">
                      <PointsPanel s={s} />
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1"><span className="text-xs font-bold text-slate-500">{t('recent_pts')}</span>
                          <button type="button" onClick={() => setLog(s)} className="text-sm font-semibold text-navy-600 min-h-[32px]">{t('pt_full_history')} ({state.points.filter((p) => p.sid === s.id).length}) →</button></div>
                        <PointsHistory sid={s.id} limit={4} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!list.length && <Empty />}
        </Card>
      )}

      {tab === 'board' && <Leaderboard />}

      {tab === 'recent' && (
        <Card c="p-5"><H>{t('pt_feed')}</H><PointsHistory showName filters limit={60} /></Card>
      )}
    </div>
  );
}
