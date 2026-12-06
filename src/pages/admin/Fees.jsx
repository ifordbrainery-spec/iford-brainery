import { classIds, classOpts, monthlyRate } from '../../lib/school.js';
import { feeItemLabel } from '../../components/fees.jsx';
import { waNumber } from '../../lib/students.js';
import { useState } from 'react';
import { CollectModal, ReceiptModal } from '../../components/fees.jsx';
import { Avatar, Badge, Btn, Card, Empty, SBadge, Seg, Stat, WaBtn } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { CURM } from '../../data/constants.js';
import { feeMsg } from '../../lib/messages.js';
import { money } from '../../lib/utils.js';
import { feeOf } from '../../store/selectors.js';

export function Fees() {
  const { state, D, t, tx, lang, canEdit } = useApp();
  const f = useFmt();
  const [cls, setCls] = useState("all");
  const [st, setSt] = useState("all");
  const [q, setQ] = useState("");
  const [pay, setPay] = useState(null);
  const [rc, setRc] = useState(null);
  const all = state.students.map((s) => ({ s, fe: feeOf(s, D.paid) })).filter((x) => x.fe.overall !== "na");
  const list = all.filter((x) => (cls === "all" || x.s.cls === cls) && (st === "all" || x.fe.overall === st) && (!q || tx(x.s.name).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.fe.due - a.fe.due || a.s.roll - b.s.roll);
  const out = all.reduce((a, x) => a + x.fe.due, 0);
  const colY = state.payments.reduce((a, p) => a + p.amount, 0);
  const cnt = (k) => all.filter((x) => x.fe.overall === k).length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat icon="wallet" label={t("collected_y")} value={money(colY)} />
        <Stat icon="alert" label={t("outstanding")} value={money(out)} />
        <Card c="p-5">
          <div className="text-sm text-slate-500 font-medium mb-3">{t("fee_status")} · {f.m(CURM)}</div>
          <div className="flex gap-2 flex-wrap">
            <Badge k="green">{t("paid")} {cnt("paid")}</Badge>
            <Badge k="red">{t("pending")} {cnt("pending")}</Badge>
            <Badge k="red">{t("overdue")} {cnt("overdue")}</Badge>
          </div>
          <div className="text-xs text-slate-500 mt-3">{t("fee_rate")}: {classIds().map((c) => `${t("cls" + c)} ${money(monthlyRate(c))}`).join(" · ")}</div>
        </Card>
      </div>
      <Card c="p-3 sm:p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <Seg val={cls} on={setCls} opts={[["all", t("all")], ...classOpts(t)]} />
        <Seg val={st} on={setSt} opts={[["all", t("all")], ["paid", t("paid")], ["pending", t("pending")], ["overdue", t("overdue")]]} />
        <input className="fld lg:max-w-xs" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>
      <Card c="overflow-hidden">
        <ul className="divide-y divide-slate-100">
          {list.map(({ s, fe }) => (
              <li key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Avatar name={s.name} photo={s.photo} size={40} />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{tx(s.name)}</div>
                    <div className="text-xs text-slate-500">{t("cls" + s.cls)} · {t("roll")} {s.roll}{fe.dueItems.length ? " · " + fe.dueItems.map((x) => feeItemLabel(x, tx, f)).join(", ") : ""}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap sm:justify-end">
                  <SBadge st={fe.overall} />
                  <span className="font-bold tabular-nums w-20 text-right">{fe.due ? money(fe.due) : "—"}</span>
                  {fe.due > 0 && !canEdit ? null : fe.due > 0 ? (
                      <span className="contents">
                        <Btn c="!min-h-[36px] !px-3 text-xs" on={() => setPay(s)}>{t("collect")}</Btn>
                        <WaBtn small phone={waNumber(s)} label={t("reminder")} text={feeMsg(lang, s, fe, f)} />
                      </span>
                    ) : (<span className="text-xs text-emerald-700 font-semibold">{t("all_paid")}</span>)}
                </div>
              </li>
            ))}
        </ul>
        {!list.length && (<Empty />)}
      </Card>
      {pay && (
          <CollectModal s={pay} onClose={() => setPay(null)} onDone={(no) => {
              setPay(null);
              setRc(no);
            }} />
        )}
      {rc && (<ReceiptModal no={rc} onClose={() => setRc(null)} />)}
    </div>
  );
}
