import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { PostList } from '../../components/PostList.jsx';
import { Remarks } from '../../components/Remarks.jsx';
import { FeeMonths, ReceiptList, ReceiptModal } from '../../components/fees.jsx';
import { Card, H, SBadge } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { money } from '../../lib/utils.js';
import { feeOf } from '../../store/selectors.js';

export function ParentFees({ sid }) {
  const { state, D, t } = useApp();
  const s = D.byId[sid];
  const fe = feeOf(s, D.paid);
  const [rc, setRc] = useState(null);
  const posts = state.posts.filter((p) => p.cls === "all" || p.cls === s.cls);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <div className="space-y-4">
        <Card c="p-5">
          <H right={(<SBadge st={fe.overall} />)}>{t("fee_status")}</H>
          {fe.due > 0 && (
              <div className="rounded-xl bg-rose-50 text-rose-800 p-3 mb-4 text-sm font-semibold flex items-center gap-2"><Icon n="alert" s={16} />{t("fee_due")}: {money(fe.due)}</div>
            )}
          <FeeMonths fe={fe} />
          <ReceiptList sid={sid} onOpen={setRc} />
        </Card>
        <Card c="p-5"><H>{t("remarks")}</H><Remarks sid={sid} /></Card>
      </div>
      <Card c="p-5"><H>{t("n_posts")}</H><PostList posts={posts} /></Card>
      {rc && (<ReceiptModal no={rc} onClose={() => setRc(null)} />)}
    </div>
  );
}
