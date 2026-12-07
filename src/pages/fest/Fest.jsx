// SPARENZA fest: the staff workspace (tabs) and the read-only live view for everyone else.
import { useEffect, useState } from 'react';
import { Card, Empty } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { DataService } from '../../services/dataService.js';
import { Categories, Editions, LiveSwitch, PointRules, Teams } from './FestSetup.jsx';
import { Participants } from './FestParticipants.jsx';
import { Programs } from './FestPrograms.jsx';
import { ResultForm, Results } from './FestResults.jsx';
import { FestScoreboard } from './FestScoreboard.jsx';
import { Tabs, useFest } from './common.jsx';

export function FestAdmin() {
  const { t } = useApp();
  const { ed } = useFest();
  const [tab, setTab] = useState(ed ? 'board' : 'setup');
  const [result, setResult] = useState(null);
  const tabs = [
    ['setup', t('fest_setup'), 'settings'], ['teams', t('teams_categories'), 'users'], ['programs', t('programs_t'), 'music'],
    ['parts', t('participants_t'), 'userPlus'], ['results', t('results_entry'), 'award'], ['board', t('live_scoreboard'), 'trophy'],
  ];
  return (
    <div className="space-y-4">
      <Tabs tabs={tabs} val={tab} on={setTab} />
      {!ed && tab !== 'setup' ? <Card c="p-6 text-center"><Empty /><p className="text-sm text-slate-500">{t('no_edition')}</p></Card> : (
        <>
          {tab === 'setup' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start [&>*]:min-w-0">
              <div className="space-y-4"><LiveSwitch /><Editions /></div>
              <PointRules />
            </div>
          )}
          {tab === 'teams' && <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-4 items-start [&>*]:min-w-0"><Teams /><Categories /></div>}
          {tab === 'programs' && <Programs openResult={setResult} />}
          {tab === 'parts' && <Participants />}
          {tab === 'results' && <Results />}
          {tab === 'board' && <FestScoreboard />}
        </>
      )}
      {result && <ResultForm p={result} onClose={() => setResult(null)} />}
    </div>
  );
}

// parents, students, committee: the scoreboard (only offered while the live switch is on, except for the committee)
export function FestLive() {
  const { state, t, role } = useApp();
  if (!state.settings.fest_live && role !== 'committee') return <Card c="p-6 text-center text-slate-500">{t('fest_not_live')}</Card>;
  return <FestScoreboard />;
}

// keeps state.fest fresh (Supabase Realtime); used in the portal shell
export function useFestLive(dispatchRaw, enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    return DataService.subscribeFest(() => DataService.loadFest().then((fest) => dispatchRaw({ type: 'FEST_LOAD', fest })).catch(() => {}));
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
}
