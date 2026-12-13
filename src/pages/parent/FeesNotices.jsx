import { Icon } from '../../components/Icon.jsx';
import { PostList } from '../../components/PostList.jsx';
import { Remarks } from '../../components/Remarks.jsx';
import { FamilyFees } from '../../components/fees.jsx';
import { Card, H } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { money } from '../../lib/utils.js';
import { feesOf } from '../../store/selectors.js';

export function ParentFees({ sid }) {
  const { state, D, t } = useApp();
  const s = D.byId[sid];
  const fees = feesOf(state, s);
  const due = fees.academic.dueNow + fees.fund.balance;
  const posts = state.posts.filter((p) => p.cls === "all" || p.cls === s.cls);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <div className="space-y-4">
        <Card c="p-5">
          <H>{t("fee_status")}</H>
          {due > 0 && (
              <div className="rounded-xl bg-rose-50 text-rose-800 p-3 mb-4 text-sm font-semibold flex items-center gap-2"><Icon n="alert" s={16} />{t("fee_due")}: {money(due)}</div>
            )}
          <FamilyFees s={s} />
        </Card>
        <Card c="p-5"><H>{t("remarks")}</H><Remarks sid={sid} /></Card>
      </div>
      <Card c="p-5"><H>{t("n_posts")}</H><PostList posts={posts} /></Card>
    </div>
  );
}
