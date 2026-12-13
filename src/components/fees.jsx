// Fees: two separate accounts per student — the Academic Fee and the SPARENZA Fest Fund.
// Each has a target (₹5,000 by default; per class in Settings, per student here) and installments of
// any amount. Every installment can be edited (amount, date, method, remarks) or deleted; Paid,
// Balance and Extra are always worked out again from what is left.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Badge, Btn, Empty, Field, Logo, Meter, Modal, Seg, WaBtn } from './ui.jsx';
import { ConfirmDelete } from './ConfirmDelete.jsx';
import { useApp, useFmt } from '../context.js';
import { TODAY, money, uid } from '../lib/utils.js';
import { FEE_KINDS, PAY_MODES, academicYear, feeDefault, feeSetup, findFeeCat } from '../lib/school.js';
import { accountOf, feesOf } from '../store/selectors.js';
import { waNumber } from '../lib/students.js';
import { feeMsg } from '../lib/messages.js';

export const FEE_TONE = { paid: 'green', ontrack: 'blue', partial: 'yellow', pending: 'red', overdue: 'red', na: 'gray' };
export const FeeBadge = ({ st }) => { const { t } = useApp(); return <Badge k={FEE_TONE[st] || 'gray'}>{t('fst_' + st)}</Badge>; };
const modeName = (m, t) => (m === 'upi' ? 'UPI' : t('pm_' + m));

// "Monthly fee · Dec 26" for installments copied from the old monthly fee categories
function legacyLabel(p, tx, f) {
  if (!p.legacy) return null;
  const c = findFeeCat(p.legacy.cat);
  const name = c ? tx(c.name) : p.legacy.cat;
  return p.legacy.month === 'once' ? name : `${name} · ${f.m(p.legacy.month)}`;
}

/* Target · Paid · Balance · Extra for one account */
export function AccountSummary({ acc, compact }) {
  const { t } = useApp();
  const pct = acc.target ? Math.min(100, Math.round((acc.paid / acc.target) * 100)) : acc.paid ? 100 : 0;
  const box = (k, v, c) => (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <div className="text-[11px] font-semibold text-slate-500">{t(k)}</div>
      <div className={'font-extrabold tabular-nums ' + (compact ? 'text-base ' : 'text-lg ') + c}>{money(v)}</div>
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {box('fee_target', acc.target, 'text-navy-900')}
        {box('fee_paid', acc.paid, 'text-emerald-700')}
        {box('fee_balance', acc.balance, acc.balance ? 'text-rose-700' : 'text-slate-400')}
        {box('fee_extra', acc.extra, acc.extra ? 'text-violet-700' : 'text-slate-400')}
      </div>
      <Meter pct={pct} color={acc.balance ? '#36429c' : '#059669'} />
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <FeeBadge st={acc.status} />
        {acc.kind === 'academic' && <span>{acc.plan === 'monthly' ? `${t('plan_monthly')} · ${money(acc.perMonth)} / ${t('month')}` : t('plan_yearly')}</span>}
        {acc.plan === 'monthly' && acc.dueNow > 0 && <span className="text-rose-700 font-semibold">{t('due_now')} {money(acc.dueNow)}</span>}
        {acc.own && <span>· {t('own_target')}</span>}
      </div>
    </div>
  );
}

/* Add or edit one installment */
export function PayForm({ s, kind, p, onClose, onSaved }) {
  const { dispatch, t, tx, toast, me, state } = useApp();
  const acc = accountOf(state, s, kind);
  const [f, setF] = useState({
    amount: p ? String(p.amount) : String(acc.dueNow || acc.balance || ''),
    date: p?.date || TODAY, mode: p?.mode || 'cash', remarks: p?.remarks || '', no: p?.no || '',
  });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErr(null); };
  const save = async (e) => {
    e.preventDefault();
    const amount = Math.round(+f.amount);
    if (!amount || amount < 1 || amount > 1000000) { setErr(t('amount_err')); return; }
    if (!f.date || f.date > TODAY) { setErr(t('date_err')); return; }
    setBusy(true);
    const rec = { ...(p || {}), id: p?.id || 'fp' + uid() + uid(), kind, sid: s.id, amount, date: f.date, mode: f.mode, remarks: f.remarks.trim() || null, no: f.no.trim() || p?.no || null, year: p?.year || academicYear(), by: p ? p.by : me || null };
    const done = await dispatch({ type: 'FEE_PAY_SAVE', p: rec });
    setBusy(false);
    if (done) { toast(p ? t('saved') : t('pay_added')); (onSaved || onClose)(done.p); }
  };
  const after = Math.max(0, acc.balance + (p ? +p.amount : 0) - (Math.round(+f.amount) || 0));
  return (
    <Modal open onClose={onClose} title={`${p ? t('edit_pay') : t('add_pay')} · ${t('fk_' + kind)} — ${tx(s.name)}`}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('amount') + ' *'} err={err === t('amount_err') ? err : null}>
            <span className="relative block">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">₹</span>
              <input inputMode="numeric" className="fld pl-7" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/\D/g, ''))} aria-label={t('amount')} autoFocus />
            </span>
          </Field>
          <div className="sm:col-span-2 -mt-1 flex flex-wrap gap-1.5">
            {[[t('fee_balance'), acc.balance + (p ? +p.amount : 0)], [t('fee_full'), acc.target]].filter(([, v]) => v > 0).map(([k, v]) => (
              <button key={k} type="button" onClick={() => set('amount', String(v))} className="rounded-lg bg-slate-100 hover:bg-navy-50 px-2.5 min-h-[32px] text-xs font-semibold text-navy-700">{k} {money(v)}</button>
            ))}
          </div>
          <Field label={t('date')} err={err === t('date_err') ? err : null}>
            <input type="date" className="fld" value={f.date} max={TODAY} onChange={(e) => set('date', e.target.value)} aria-label={t('date')} />
          </Field>
        </div>
        <Field label={t('pay_method')}>
          <Seg val={f.mode} on={(v) => set('mode', v)} opts={PAY_MODES.map((m) => [m, modeName(m, t)])} />
        </Field>
        <Field label={t('receipt_no')}>
          <input className="fld" value={f.no} onChange={(e) => set('no', e.target.value)} maxLength={40} placeholder={t('receipt_auto')} aria-label={t('receipt_no')} />
        </Field>
        <Field label={t('pay_remarks')}>
          <input className="fld" value={f.remarks} onChange={(e) => set('remarks', e.target.value)} maxLength={160} placeholder={t('remarks_ph')} aria-label={t('pay_remarks')} />
        </Field>
        <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 flex flex-wrap gap-x-4">
          <span>{t('fee_target')}: <b>{money(acc.target)}</b></span>
          <span>{t('balance_after')}: <b className={after ? 'text-rose-700' : 'text-emerald-700'}>{money(after)}</b></span>
        </div>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit" disabled={busy}><Icon n="check" s={16} />{p ? t('save') : t('confirm_pay')}</Btn></div>
      </form>
    </Modal>
  );
}

/* The student's own target (and, for the Academic Fee, yearly or monthly plan) */
export function TargetForm({ s, kind, onClose }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const acc = accountOf(state, s, kind);
  const def = feeDefault(kind, s.cls);
  const [amount, setAmount] = useState(String(acc.target));
  const [plan, setPlan] = useState(acc.plan);
  const save = async (e) => {
    e.preventDefault();
    const n = Math.round(+amount);
    if (amount === '' || n < 0 || n > 1000000) return;
    const samePlan = kind !== 'academic' || plan === (feeSetup().academic.plan || 'yearly');
    const done = n === def && samePlan
      ? await dispatch({ type: 'FEE_TARGET_SAVE', kind, sid: s.id, amount: null, plan: null })
      : await dispatch({ type: 'FEE_TARGET_SAVE', kind, sid: s.id, amount: n, plan: kind === 'academic' ? plan : null });
    if (done) { toast(t('saved')); onClose(); }
  };
  const reset = async () => { if (await dispatch({ type: 'FEE_TARGET_SAVE', kind, sid: s.id, amount: null, plan: null })) { toast(t('saved')); onClose(); } };
  return (
    <Modal open onClose={onClose} title={`${t('edit_target')} · ${t('fk_' + kind)} — ${tx(s.name)}`}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <Field label={t('fee_target')}>
          <span className="relative block">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">₹</span>
            <input inputMode="numeric" className="fld pl-7" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} aria-label={t('fee_target')} />
          </span>
        </Field>
        {kind === 'academic' && (
          <Field label={t('fee_plan')}>
            <Seg val={plan} on={setPlan} opts={[['yearly', t('plan_yearly')], ['monthly', t('plan_monthly')]]} />
          </Field>
        )}
        <p className="text-xs text-slate-500">{t('target_help')} {t('default_is')} {money(def)}.</p>
        <div className="flex gap-2 justify-between flex-wrap">
          {acc.own ? <Btn kind="ghost" on={reset}>{t('use_default')}</Btn> : <span />}
          <div className="flex gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
        </div>
      </form>
    </Modal>
  );
}

/* Installment history of one account: date, amount, method, remarks, receipt; ✏️ edit · 🗑 delete */
export function InstallmentList({ s, kind, editable, onReceipt }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const f = useFmt();
  const acc = accountOf(state, s, kind);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  if (!acc.pays.length) return <p className="text-sm text-slate-500 py-2">{t('no_pays')}</p>;
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {acc.pays.map((p) => (
          <li key={p.id} className="py-2.5 flex items-center gap-3">
            <button type="button" onClick={() => onReceipt?.(p.id)} className="w-9 h-9 rounded-lg bg-navy-50 text-navy-600 grid place-items-center shrink-0" title={t('receipt')} aria-label={t('receipt')}><Icon n="receipt" s={17} /></button>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold">{money(p.amount)} <span className="font-normal text-slate-500">· {modeName(p.mode, t)}</span></span>
              <span className="block text-xs text-slate-500 truncate">{f.d(p.date)}{p.no ? ' · ' + p.no : ''}{p.remarks ? ' · ' + p.remarks : ''}{legacyLabel(p, tx, f) ? ' · ' + legacyLabel(p, tx, f) : ''}{p.by ? ' · ' + tx(p.by) : ''}</span>
            </span>
            {editable && (
              <span className="flex gap-1 shrink-0">
                <button type="button" onClick={() => setEdit(p)} className="w-9 h-9 rounded-xl grid place-items-center text-slate-500 hover:text-navy-700 hover:bg-navy-50" title={t('edit')} aria-label={`${t('edit')} ${money(p.amount)} ${f.d(p.date)}`}><Icon n="edit" s={15} /></button>
                <button type="button" onClick={() => setDel(p)} className="w-9 h-9 rounded-xl grid place-items-center text-slate-400 hover:text-rose-600 hover:bg-rose-50" title={t('del')} aria-label={`${t('del')} ${money(p.amount)} ${f.d(p.date)}`}><Icon n="trash" s={15} /></button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {edit && <PayForm s={s} kind={kind} p={edit} onClose={() => setEdit(null)} />}
      {del && (
        <ConfirmDelete title={t('del_pay_t')} question={`${t('del_pay_q')} ${money(del.amount)} · ${f.d(del.date)}${del.no ? ' · ' + del.no : ''}?`}
          note={t('del_pay_note')} onClose={() => setDel(null)}
          onConfirm={async () => { const ok = await dispatch({ type: 'FEE_PAY_DEL', id: del.id, kind: del.kind }); if (ok) toast(t('removed')); return !!ok; }} />
      )}
    </>
  );
}

/* Both accounts of one student, with everything editable (Fees page, student profile) */
export function StudentFees({ s, onClose, only }) {
  const { state, t, tx, lang, canEdit } = useApp();
  const [pay, setPay] = useState(null);
  const [target, setTarget] = useState(null);
  const [rc, setRc] = useState(null);
  const fees = feesOf(state, s);
  const kinds = only ? [only] : FEE_KINDS;
  const body = (
    <div className="space-y-5">
      {kinds.map((k) => (
        <section key={k} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-navy-900 flex items-center gap-2"><Icon n={k === 'fund' ? 'trophy' : 'wallet'} s={16} />{t('fk_' + k)}</h4>
            {canEdit && (
              <span className="flex gap-2">
                <Btn kind="ghost" c="!min-h-[36px] !px-3 text-xs" on={() => setTarget(k)}><Icon n="edit" s={14} />{t('edit_target')}</Btn>
                <Btn c="!min-h-[36px] !px-3 text-xs" on={() => setPay(k)}><Icon n="plus" s={14} />{t('add_pay')}</Btn>
              </span>
            )}
          </div>
          <AccountSummary acc={fees[k]} />
          <InstallmentList s={s} kind={k} editable={canEdit} onReceipt={setRc} />
        </section>
      ))}
      {canEdit && (fees.academic.balance || fees.fund.balance) > 0 && (
        <WaBtn phone={waNumber(s)} label={t('reminder')} text={feeMsg(lang, s, fees)} />
      )}
      {pay && <PayForm s={s} kind={pay} onClose={() => setPay(null)} onSaved={(p) => { setPay(null); setRc(p.id); }} />}
      {target && <TargetForm s={s} kind={target} onClose={() => setTarget(null)} />}
      {rc && <ReceiptModal id={rc} onClose={() => setRc(null)} />}
    </div>
  );
  if (!onClose) return body;
  return <Modal open wide onClose={onClose} title={`${t('fees_of')} — ${tx(s.name)} · ${t('cls' + s.cls)} · ${t('roll')} ${s.roll}`}>{body}</Modal>;
}

/* Receipt for one installment */
export function ReceiptModal({ id, onClose }) {
  const { state, D, t, tx, toast } = useApp();
  const f = useFmt();
  const p = (state.feePays || []).find((x) => x.id === id);
  if (!p) return null;
  const s = D.byId[p.sid];
  if (!s) return null;
  const acc = accountOf(state, s, p.kind);
  const rows = [
    [t('receipt_no'), p.no || '—'], [t('date'), f.d(p.date)], [t('recv_from'), tx(s.father) || '—'],
    [t('student_word'), `${tx(s.name)} · ${t('cls' + s.cls)} · ${t('roll')} ${s.roll}`],
    [t('for_items'), t('fk_' + p.kind) + ' ' + (p.year || academicYear())], [t('pay_method'), modeName(p.mode, t)],
    ...(p.remarks ? [[t('pay_remarks'), p.remarks]] : []),
    [t('fee_paid') + ' (' + t('total') + ')', money(acc.paid)], [t('fee_balance'), money(acc.balance)],
  ];
  const txt = `${t('app')}\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n${t('amount')}: ${money(p.amount)}`;
  const cp = () => { try { navigator.clipboard.writeText(txt).then(() => toast(t('copied')), () => {}); } catch (e) { /* ignore */ } };
  return (
    <Modal open onClose={onClose} title={t('receipt')}>
      <div className="rounded-2xl border-2 border-dashed border-navy-200 p-5 bg-gradient-to-b from-navy-50/60 to-white">
        <div className="flex items-center gap-3 pb-4 border-b border-navy-100">
          <Logo s={44} />
          <div>
            <div className="font-extrabold text-navy-900 leading-tight">{t('app')}</div>
            <div className="text-xs text-slate-500">{t('receipt')} · {t('fk_' + p.kind)}</div>
          </div>
        </div>
        <dl className="text-sm py-3 space-y-2">
          {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>)}
        </dl>
        <div className="flex justify-between items-center border-t border-navy-100 pt-3">
          <span className="font-semibold">{t('amount')}</span>
          <span className="text-2xl font-extrabold text-navy-900">{money(p.amount)}</span>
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

/* Parents & students: both accounts, read-only, with receipts */
export function FamilyFees({ s }) {
  const { state, t } = useApp();
  const [rc, setRc] = useState(null);
  const fees = feesOf(state, s);
  return (
    <div className="space-y-5">
      {FEE_KINDS.filter((k) => fees[k].status !== 'na' || fees[k].pays.length).map((k) => (
        <section key={k} className="space-y-3">
          <h4 className="font-bold text-navy-900 flex items-center gap-2"><Icon n={k === 'fund' ? 'trophy' : 'wallet'} s={16} />{t('fk_' + k)}</h4>
          <AccountSummary acc={fees[k]} />
          <InstallmentList s={s} kind={k} onReceipt={setRc} />
        </section>
      ))}
      {fees.academic.status === 'na' && fees.fund.status === 'na' && !fees.academic.pays.length && !fees.fund.pays.length && <Empty />}
      {rc && <ReceiptModal id={rc} onClose={() => setRc(null)} />}
    </div>
  );
}
