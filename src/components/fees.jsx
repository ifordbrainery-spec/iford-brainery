import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Badge, Btn, Empty, Logo, Modal, Seg, WaBtn } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { FEE_RATE } from '../data/constants.js';
import { TODAY, money } from '../lib/utils.js';
import { feeOf } from '../store/selectors.js';

export function FeeMonths({ fe }) {
  const { t } = useApp();
  const f = useFmt();
  if (!fe.months.length) return (<Badge k="gray">{t("batch27")} · {t("na")}</Badge>);
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
      {fe.months.map((x) => (
          <div key={x.m} className={"rounded-xl p-2.5 ring-1 ring-inset " + (x.st === "paid" ? "bg-emerald-50 ring-emerald-200" : x.st === "upcoming" ? "bg-slate-50 ring-slate-200" : "bg-rose-50 ring-rose-200")}>
            <div className="text-sm font-bold text-slate-800">{f.m(x.m)}</div>
            <div className={"text-xs font-semibold " + (x.st === "paid" ? "text-emerald-700" : x.st === "upcoming" ? "text-slate-500" : "text-rose-700")}>
              {t(x.st)}
            </div>
          </div>
        ))}
    </div>
  );
}

export function ReceiptList({ sid, onOpen }) {
  const { state, t } = useApp();
  const f = useFmt();
  const g = {};
  state.payments.filter((p) => p.sid === sid).forEach((p) => {
    (g[p.no] = g[p.no] || []).push(p);
  });
  const l = Object.entries(g).reverse();
  return (
    <div className="mt-5">
      <h4 className="font-bold text-navy-800 mb-2">{t("receipts")}</h4>
      {l.length ? (
          <ul className="divide-y divide-slate-100">
            {l.map(([no, ps]) => (
                <li key={no}>
                  <button onClick={() => onOpen(no)} className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2">
                    <span className="w-9 h-9 rounded-lg bg-navy-50 text-navy-600 grid place-items-center">
                      <Icon n="receipt" s={17} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold">{no}</span>
                      <span className="block text-xs text-slate-500">{ps.map((p) => f.m(p.month)).join(", ")} · {f.d(ps[0].date)}</span>
                    </span>
                    <span className="font-bold tabular-nums whitespace-nowrap">
                      {money(ps.reduce((a, p) => a + p.amount, 0))}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        ) : (<Empty />)}
    </div>
  );
}

export function CollectModal({ s, onClose, onDone }) {
  const { state, D, dispatch, t, tx, toast } = useApp();
  const f = useFmt();
  const fe = feeOf(s, D.paid);
  const unpaid = fe.months.filter((x) => x.st !== "paid").map((x) => x.m);
  const [sel, setSel] = useState(fe.dueMonths.length ? fe.dueMonths : unpaid.slice(0, 1));
  const [mode, setMode] = useState("cash");
  const rate = FEE_RATE[s.cls];
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const done = await dispatch({ type: "PAY", sid: s.id, months: [...sel].sort(), mode, amount: rate, date: TODAY });
    setBusy(false);
    if (done) {
      toast(t("saved"));
      onDone(done.no);
    }
  };
  return (
    <Modal open={true} onClose={onClose} title={t("collect") + " — " + tx(s.name)}>
      <div className="text-sm text-slate-500 mb-2">{t("sel_months")} · {t("fee_rate")} {money(rate)}</div>
      <div className="grid grid-cols-3 gap-2">
        {unpaid.map((m) => {
            const on = sel.includes(m);
            return (
              <button key={m} onClick={() => setSel(on ? sel.filter((x) => x !== m) : [...sel, m])} className={"min-h-[44px] rounded-xl text-sm font-semibold ring-1 ring-inset " + (on ? "bg-navy-700 text-white ring-navy-700" : "bg-white ring-slate-200 text-slate-700")}>
                {f.m(m)}
              </button>
            );
          })}
      </div>
      <div className="mt-4 text-sm font-semibold text-slate-700 mb-1.5">{t("mode")}</div>
      <Seg val={mode} on={setMode} opts={[["cash", t("cash")], ["upi", "UPI"], ["bank", t("bank")]]} />
      <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
        <div>
          <div className="text-xs text-slate-500">{t("amount")}</div>
          <div className="text-2xl font-extrabold text-navy-900">{money(sel.length * rate)}</div>
        </div>
        <Btn disabled={!sel.length || busy} on={go}><Icon n="check" s={16} />{t("confirm_pay")}</Btn>
      </div>
    </Modal>
  );
}

export function ReceiptModal({ no, onClose }) {
  const { state, D, t, tx, lang, toast } = useApp();
  const f = useFmt();
  const ps = state.payments.filter((p) => p.no === no);
  if (!ps.length) return null;
  const s = D.byId[ps[0].sid];
  const tot = ps.reduce((a, p) => a + p.amount, 0);
  const txt = `${t("app")}
${t("receipt_no")}: ${no}
${t("date")}: ${f.d(ps[0].date)}
${t("recv_from")}: ${tx(s.father)} (${tx(s.name)}, ${t("cls")} ${s.cls}, ${t("roll")} ${s.roll})
${t("month")}: ${ps.map((p) => f.m(p.month)).join(", ")}
${t("amount")}: ${money(tot)} · ${t(ps[0].mode)}`;
  const cp = () => {
    try {
      navigator.clipboard.writeText(txt).then(() => toast(t("copied")), () => {
      });
    } catch (e) {
    }
  };
  return (
    <Modal open={true} onClose={onClose} title={t("receipt")}>
      <div className="rounded-2xl border-2 border-dashed border-navy-200 p-5 bg-gradient-to-b from-navy-50/60 to-white">
        <div className="flex items-center gap-3 pb-4 border-b border-navy-100">
          <Logo s={44} />
          <div>
            <div className="font-extrabold text-navy-900 leading-tight">{t("app")}</div>
            <div className="text-xs text-slate-500">{t("receipt")} · 2026–27</div>
          </div>
        </div>
        <dl className="text-sm py-3 space-y-2">
          {[[t("receipt_no"), no], [t("date"), f.d(ps[0].date)], [t("recv_from"), `${tx(s.father)}`], [t("n_students").split(" ")[0], `${tx(s.name)} · ${t("cls")} ${s.cls} · ${t("roll")} ${s.roll}`], [t("month"), ps.map((p) => f.m(p.month)).join(", ")], [t("mode"), t(ps[0].mode)]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-slate-500">{k}</dt>
                <dd className="font-semibold text-right">{v}</dd>
              </div>
            ))}
        </dl>
        <div className="flex justify-between items-center border-t border-navy-100 pt-3">
          <span className="font-semibold">{t("total")}</span>
          <span className="text-2xl font-extrabold text-navy-900">{money(tot)}</span>
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700">
          <Icon n="check" s={14} />
          {t("digital")}
        </div>
      </div>
      <div className="flex gap-2 mt-4 flex-wrap">
        <Btn kind="ghost" on={cp}><Icon n="copy" s={16} />{t("copy")}</Btn>
        <WaBtn phone={s.whatsapp || s.phone} label="WhatsApp" text={txt} />
      </div>
    </Modal>
  );
}
