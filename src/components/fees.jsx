// Fees: status grid per category, collection, receipts. Fee categories (monthly or one-time)
// and their amounts per class come from Settings.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Badge, Btn, Empty, Logo, Modal, Seg, WaBtn } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { TODAY, money } from '../lib/utils.js';
import { feeCats, findFeeCat } from '../lib/school.js';
import { feeOf } from '../store/selectors.js';

// "Dec 26" for the main monthly fee, "Bus fee · Dec 26" for other monthly fees, "Exam fee" for one-time fees
export function feeItemLabel(item, tx, f) {
  const cat = findFeeCat(item.cat);
  const name = cat ? tx(cat.name) : item.cat;
  if (item.m === 'once' || item.month === 'once') return name;
  const firstMonthly = feeCats().find((c) => c.kind === 'monthly');
  const m = f.m(item.m || item.month);
  return firstMonthly && firstMonthly.id === item.cat ? m : `${name} · ${m}`;
}

const tone = (st) => (st === 'paid' ? ['bg-emerald-50 ring-emerald-200', 'text-emerald-700'] : st === 'upcoming' ? ['bg-slate-50 ring-slate-200', 'text-slate-500'] : ['bg-rose-50 ring-rose-200', 'text-rose-700']);

export function FeeMonths({ fe }) {
  const { t, tx } = useApp();
  const f = useFmt();
  if (!fe.items.length) return <Badge k="gray">{t('na')}</Badge>;
  const cats = [...new Set(fe.items.map((x) => x.cat))];
  return (
    <div className="space-y-4">
      {cats.map((c) => {
        const cat = findFeeCat(c);
        const list = fe.items.filter((x) => x.cat === c);
        return (
          <div key={c}>
            <div className="text-xs font-bold text-slate-500 mb-1.5">{cat ? tx(cat.name) : c} · {money(list[0].amount)}{cat?.kind === 'monthly' ? ' / ' + t('month') : ''}</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {list.map((x) => (
                <div key={x.m} className={'rounded-xl p-2.5 ring-1 ring-inset ' + tone(x.st)[0]}>
                  <div className="text-sm font-bold text-slate-800">{x.m === 'once' ? (cat ? tx(cat.name) : c) : f.m(x.m)}</div>
                  <div className={'text-xs font-semibold ' + tone(x.st)[1]}>{t(x.st)}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ReceiptList({ sid, onOpen }) {
  const { state, t, tx } = useApp();
  const f = useFmt();
  const g = {};
  state.payments.filter((p) => p.sid === sid).forEach((p) => { (g[p.no] = g[p.no] || []).push(p); });
  const l = Object.entries(g).reverse();
  return (
    <div className="mt-5">
      <h4 className="font-bold text-navy-800 mb-2">{t('receipts')}</h4>
      {l.length ? (
        <ul className="divide-y divide-slate-100">
          {l.map(([no, ps]) => (
            <li key={no}>
              <button onClick={() => onOpen(no)} className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2">
                <span className="w-9 h-9 rounded-lg bg-navy-50 text-navy-600 grid place-items-center"><Icon n="receipt" s={17} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold">{no}</span>
                  <span className="block text-xs text-slate-500 truncate">{ps.map((p) => feeItemLabel(p, tx, f)).join(', ')} · {f.d(ps[0].date)}</span>
                </span>
                <span className="font-bold tabular-nums whitespace-nowrap">{money(ps.reduce((a, p) => a + p.amount, 0))}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <Empty />}
    </div>
  );
}

export function CollectModal({ s, onClose, onDone }) {
  const { D, dispatch, t, tx, toast } = useApp();
  const f = useFmt();
  const fe = feeOf(s, D.paid);
  const unpaid = fe.items.filter((x) => x.st !== 'paid');
  const key = (x) => x.cat + '|' + x.m;
  const [sel, setSel] = useState(() => (fe.dueItems.length ? fe.dueItems : unpaid.slice(0, 1)).map(key));
  const [mode, setMode] = useState('cash');
  const [busy, setBusy] = useState(false);
  const chosen = unpaid.filter((x) => sel.includes(key(x)));
  const go = async () => {
    setBusy(true);
    const done = await dispatch({ type: 'PAY', sid: s.id, items: chosen.map((x) => ({ cat: x.cat, month: x.m, amount: x.amount })), mode, date: TODAY });
    setBusy(false);
    if (done) { toast(t('saved')); onDone(done.no); }
  };
  const cats = [...new Set(unpaid.map((x) => x.cat))];
  return (
    <Modal open onClose={onClose} title={t('collect') + ' — ' + tx(s.name)}>
      <div className="space-y-4">
        {cats.map((c) => {
          const cat = findFeeCat(c);
          return (
            <div key={c}>
              <div className="text-sm text-slate-500 mb-1.5">{cat ? tx(cat.name) : c} · {money(unpaid.find((x) => x.cat === c).amount)}</div>
              <div className="grid grid-cols-3 gap-2">
                {unpaid.filter((x) => x.cat === c).map((x) => {
                  const on = sel.includes(key(x));
                  return (
                    <button key={key(x)} onClick={() => setSel(on ? sel.filter((k) => k !== key(x)) : [...sel, key(x)])} className={'min-h-[44px] rounded-xl text-sm font-semibold ring-1 ring-inset px-2 ' + (on ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white ring-slate-200 text-slate-700')}>
                      {x.m === 'once' ? (cat ? tx(cat.name) : c) : f.m(x.m)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {!unpaid.length && <div className="text-sm text-emerald-700 font-semibold">{t('all_paid')}</div>}
      </div>
      <div className="mt-4 text-sm font-semibold text-slate-700 mb-1.5">{t('mode')}</div>
      <Seg val={mode} on={setMode} opts={[['cash', t('cash')], ['upi', 'UPI'], ['bank', t('bank')]]} />
      <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
        <div>
          <div className="text-xs text-slate-500">{t('amount')}</div>
          <div className="text-2xl font-extrabold text-navy-900">{money(chosen.reduce((a, x) => a + x.amount, 0))}</div>
        </div>
        <Btn disabled={!chosen.length || busy} on={go}><Icon n="check" s={16} />{t('confirm_pay')}</Btn>
      </div>
    </Modal>
  );
}

export function ReceiptModal({ no, onClose }) {
  const { state, D, t, tx, toast } = useApp();
  const f = useFmt();
  const ps = state.payments.filter((p) => p.no === no);
  if (!ps.length) return null;
  const s = D.byId[ps[0].sid];
  const tot = ps.reduce((a, p) => a + p.amount, 0);
  const items = ps.map((p) => feeItemLabel(p, tx, f)).join(', ');
  const txt = `${t('app')}\n${t('receipt_no')}: ${no}\n${t('date')}: ${f.d(ps[0].date)}\n${t('recv_from')}: ${tx(s.father)} (${tx(s.name)}, ${t('cls' + s.cls)}, ${t('roll')} ${s.roll})\n${t('for_items')}: ${items}\n${t('amount')}: ${money(tot)} · ${t(ps[0].mode)}`;
  const cp = () => { try { navigator.clipboard.writeText(txt).then(() => toast(t('copied')), () => {}); } catch (e) { /* ignore */ } };
  return (
    <Modal open onClose={onClose} title={t('receipt')}>
      <div className="rounded-2xl border-2 border-dashed border-navy-200 p-5 bg-gradient-to-b from-navy-50/60 to-white">
        <div className="flex items-center gap-3 pb-4 border-b border-navy-100">
          <Logo s={44} />
          <div>
            <div className="font-extrabold text-navy-900 leading-tight">{t('app')}</div>
            <div className="text-xs text-slate-500">{t('receipt')}</div>
          </div>
        </div>
        <dl className="text-sm py-3 space-y-2">
          {[[t('receipt_no'), no], [t('date'), f.d(ps[0].date)], [t('recv_from'), tx(s.father) || '—'], [t('student_word'), `${tx(s.name)} · ${t('cls' + s.cls)} · ${t('roll')} ${s.roll}`], [t('for_items'), items], [t('mode'), t(ps[0].mode)]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>
          ))}
        </dl>
        <div className="flex justify-between items-center border-t border-navy-100 pt-3">
          <span className="font-semibold">{t('total')}</span>
          <span className="text-2xl font-extrabold text-navy-900">{money(tot)}</span>
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700"><Icon n="check" s={14} />{t('digital')}</div>
      </div>
      <div className="flex gap-2 mt-4 flex-wrap">
        <Btn kind="ghost" on={cp}><Icon n="copy" s={16} />{t('copy')}</Btn>
        <WaBtn phone={s.whatsapp || s.phone} label="WhatsApp" text={txt} />
      </div>
    </Modal>
  );
}
