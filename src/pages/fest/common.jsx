// Shared bits for the SPARENZA fest pages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { useApp } from '../../context.js';
import { currentEdition, emptyFest, festView, scoreboard } from '../../lib/fest.js';

// the edition on screen + all its data and the computed scoreboard
export function useFest() {
  const { state } = useApp();
  const fest = state.fest || emptyFest();
  const ed = currentEdition(fest, state.settings);
  const v = useMemo(() => festView(fest, ed?.id), [fest, ed?.id]);
  const sb = useMemo(() => scoreboard(v), [v]);
  return { fest, ed, v, sb };
}

export const TeamDot = ({ team, s = 12 }) => (
  <span className="inline-block rounded-full shrink-0 ring-2 ring-white" style={{ width: s, height: s, background: team?.color || '#94a3b8' }} />
);

export function TeamTag({ team }) {
  const { tx } = useApp();
  if (!team) return <span className="text-slate-400">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset" style={{ color: team.color, background: team.color + '14', boxShadow: `inset 0 0 0 1px ${team.color}40` }}>
      <TeamDot team={team} s={8} />{tx(team.name)}
    </span>
  );
}

export const STAGE = { stage: 'stage', off: 'off_stage' };
export const KIND = { ind: 'individual', grp: 'group_item' };

// on/off switch
export function Toggle({ on, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={'relative inline-flex h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ' + (on ? 'bg-emerald-600' : 'bg-slate-300')}>
      <span className={'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ' + (on ? 'left-6' : 'left-1')} />
    </button>
  );
}

// delete with a second tap to confirm
export function DelBtn({ onDelete, label, small }) {
  const { t } = useApp();
  const [arm, setArm] = useState(false);
  const tm = useRef(null);
  useEffect(() => () => clearTimeout(tm.current), []);
  const click = () => {
    if (arm) { clearTimeout(tm.current); setArm(false); onDelete(); return; }
    setArm(true); tm.current = setTimeout(() => setArm(false), 3000);
  };
  return (
    <button onClick={click} aria-label={label || t('del')} title={label || t('del')}
      className={'rounded-xl grid place-items-center transition ' + (small ? 'h-9 ' : 'h-10 ') + (arm ? 'px-3 bg-rose-600 text-white text-xs font-bold' : (small ? 'w-9 ' : 'w-10 ') + 'text-slate-400 hover:text-rose-600 hover:bg-rose-50')}>
      {arm ? t('tap_confirm') : <Icon n="trash" s={16} />}
    </button>
  );
}

export const IconBtn = ({ n, label, on, c = '' }) => (
  <button onClick={on} aria-label={label} title={label} className={'w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100 ' + c}><Icon n={n} s={16} /></button>
);

// scrollable tab strip
export function Tabs({ tabs, val, on }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto noscroll -mx-1 px-1 pb-1" role="tablist">
      {tabs.map(([k, lb, ic]) => (
        <button key={k} role="tab" aria-selected={val === k} onClick={() => on(k)}
          className={'shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 min-h-[42px] text-sm font-semibold whitespace-nowrap ring-1 ring-inset ' + (val === k ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
          {ic && <Icon n={ic} s={15} />}{lb}
        </button>
      ))}
    </div>
  );
}

// bilingual name inputs
export function NameFields({ val, set, errEn, enLabel, mlLabel }) {
  const { t } = useApp();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="block"><span className="block text-sm font-semibold text-slate-700 mb-1.5">{enLabel || t('name_en')} *</span>
        <input className="fld" value={val.en} onChange={(e) => set({ ...val, en: e.target.value })} />
        {errEn && <span className="block text-xs text-rose-600 mt-1">{errEn}</span>}
      </label>
      <label className="block"><span className="block text-sm font-semibold text-slate-700 mb-1.5">{mlLabel || t('name_ml')}</span>
        <input className="fld" value={val.ml} onChange={(e) => set({ ...val, ml: e.target.value })} />
      </label>
    </div>
  );
}

export const bi = (n) => (typeof n === 'object' && n ? { en: n.en || '', ml: n.ml || '' } : { en: n || '', ml: '' });
export const biOut = (v) => { const en = v.en.trim() || v.ml.trim(); return { en, ml: v.ml.trim() || en }; };
