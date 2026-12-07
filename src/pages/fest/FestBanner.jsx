// "SPARENZA is live" strip for the parent & student dashboards (only while the live switch is on).
import { Icon } from '../../components/Icon.jsx';
import { useApp } from '../../context.js';
import { useFest } from './common.jsx';

export function FestBanner({ onOpen }) {
  const { state, t, tx } = useApp();
  const { ed, sb } = useFest();
  if (!state.settings.fest_live || !ed) return null;
  const lead = sb.teams[0];
  return (
    <button onClick={onOpen} className="w-full text-left rounded-2xl p-4 text-white bg-gradient-to-r from-navy-900 via-navy-700 to-violet-700 flex items-center gap-4 flex-wrap hover:opacity-95">
      <span className="w-11 h-11 rounded-xl bg-white/15 grid place-items-center shrink-0"><Icon n="trophy" s={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold tracking-[0.18em] text-navy-100"><span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse mr-1.5" />{t('live_word').toUpperCase()}</span>
        <span className="block font-extrabold text-lg leading-tight">{tx(ed.name)}</span>
        {lead && lead.pts > 0 && <span className="block text-sm text-navy-100">{t('leading_team').replace('{team}', tx(lead.team.name)).replace('{n}', lead.pts)}</span>}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 min-h-[40px] text-sm font-semibold">{t('view_scoreboard')}<Icon n="arrowR" s={15} /></span>
    </button>
  );
}
