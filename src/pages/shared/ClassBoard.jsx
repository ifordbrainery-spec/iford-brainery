// Parents & students: the notice board, and homework / study material for the child's class.
import { useState } from 'react';
import { PostList, postsFor } from '../../components/PostList.jsx';
import { Card, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';

export function NoticeBoard({ sid }) {
  const { state, D } = useApp();
  const s = D.byId[sid];
  return <Card c="p-5"><PostList posts={postsFor(state.posts, s?.cls, ['notice'])} /></Card>;
}

export function StudyMaterials({ sid }) {
  const { state, D, t } = useApp();
  const s = D.byId[sid];
  const [kind, setKind] = useState('all');
  const types = kind === 'all' ? ['homework', 'material'] : [kind];
  return (
    <div className="space-y-4">
      <Seg val={kind} on={setKind} opts={[['all', t('all')], ['homework', t('homework')], ['material', t('material')]]} />
      <Card c="p-5"><PostList posts={postsFor(state.posts, s?.cls, types)} sid={sid} /></Card>
    </div>
  );
}
