// Parents & students: the child's points, history and the leaderboard.
import { Card, H } from '../../components/ui.jsx';
import { Leaderboard, PointsHistory, PointsSummary } from '../../components/points.jsx';
import { useApp } from '../../context.js';

export function MyPoints({ sid }) {
  const { t } = useApp();
  return (
    <div className="space-y-5">
      <PointsSummary sid={sid} />
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
        <section>
          <h2 className="text-xl font-extrabold text-navy-900 mb-3">{t('ranking')}</h2>
          <Leaderboard highlight={sid} />
        </section>
        <Card c="p-5 xl:sticky xl:top-24"><H>{t('pts_history')}</H><PointsHistory sid={sid} limit={40} /></Card>
      </div>
    </div>
  );
}
