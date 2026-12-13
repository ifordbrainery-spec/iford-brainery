// Fee management: Academic Fee and SPARENZA Fest Fund, kept completely separate.
// Each student row shows Target · Paid · Balance (and Extra); open it to add, edit or delete
// installments and to change the student's own target / plan.
import { useState } from 'react';
import { Field, Modal } from '../../components/ui.jsx';
import { PAY_MODES, academicYear } from '../../lib/school.js';
import { TODAY, uid } from '../../lib/utils.js';
import { Icon } from '../../components/Icon.jsx';
import { FeeBadge, PayForm, ReceiptModal, StudentFees } from '../../components/fees.jsx';
import { Avatar, Btn, Card, Empty, Seg, Stat, WaBtn } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { classOpts, feeSetup } from '../../lib/school.js';
import { feeMsg } from '../../lib/messages.js';
import { waNumber } from '../../lib/students.js';
import { money } from '../../lib/utils.js';
import { feesOf } from '../../store/selectors.js';

const nStud = (n, t) => `${n} ${n === 1 ? t('student_one') : t('students_n')}`;
const modeLabel = (m, t) => (m === 'upi' ? 'UPI' : t('pm_' + m));

/* Pay off the remaining balance (up to the target) of several students in one step — one installment
   each, only in this account (Academic Fee or SPARENZA Fest Fund). Students already fully paid are skipped,
   so nothing is ever paid twice. Every installment can be edited or deleted afterwards. */
function BulkPayModal({ kind, rows, title, onClose }) {
  const { dispatch, t, tx, toast, me } = useApp();
  const due = rows.filter((x) => x.acc.balance > 0);
  const skipped = rows.length - due.length;
  const [date, setDate] = useState(TODAY);
  const [mode, setMode] = useState('cash');
  const [remarks, setRemarks] = useState(t('full_payment_rm'));
  const [busy, setBusy] = useState(false);
  const total = due.reduce((a, x) => a + x.acc.balance, 0);
  const go = async () => {
    if (!due.length || !date || date > TODAY) return;
    setBusy(true);
    const pays = due.map((x) => ({ id: 'fp' + uid() + uid(), kind, sid: x.s.id, amount: x.acc.balance, date, mode, remarks: remarks.trim() || null, no: null, year: academicYear(), by: me || null }));
    const ok = await dispatch({ type: 'FEE_PAY_BULK', kind, pays });
    setBusy(false);
    if (ok) { toast(`${t('marked_full')}: ${nStud(due.length, t)} · ${money(total)}`); onClose(true); }
  };
  return (
    <Modal open onClose={() => onClose(false)} title={`${title} · ${t('fk_' + kind)}`}>
      <div className="space-y-4">
        <div className="rounded-xl bg-emerald-50 ring-1 ring-emerald-100 p-3 text-sm text-emerald-900">
          <div className="font-bold text-base">{nStud(due.length, t)} · {money(total)}</div>
          <div>{t('bulk_explain')}</div>
          {skipped > 0 && <div className="text-emerald-800 mt-1">{skipped} {t('bulk_fee_skipped')}</div>}
        </div>
        {due.length > 0 && (
          <ul className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200 text-sm">
            {due.map((x) => <li key={x.s.id} className="px-3 py-1.5 flex justify-between gap-2"><span className="truncate">{tx(x.s.name)} <span className="text-slate-500">· {t('cls' + x.s.cls)}</span></span><b className="tabular-nums">{money(x.acc.balance)}</b></li>)}
          </ul>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('date')}><input type="date" className="fld" value={date} max={TODAY} onChange={(e) => setDate(e.target.value)} aria-label={t('date')} /></Field>
          <Field label={t('pay_remarks')}><input className="fld" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={160} aria-label={t('pay_remarks')} /></Field>
        </div>
        <Field label={t('pay_method')}><Seg val={mode} on={setMode} opts={PAY_MODES.map((m) => [m, modeLabel(m, t)])} /></Field>
        <p className="text-xs text-slate-500">{t('bulk_receipts')}</p>
        <div className="flex justify-end gap-2">
          <Btn kind="ghost" on={() => onClose(false)}>{t('cancel')}</Btn>
          <Btn disabled={!due.length || busy} on={go}><Icon n="check" s={16} />{busy ? t('saving') : `${t('confirm_full')} (${due.length})`}</Btn>
        </div>
      </div>
    </Modal>
  );
}

export function Fees() {
  const { state, dispatch, t, tx, lang, toast, canEdit, me } = useApp();
  const [sel, setSel] = useState(() => new Set()); // checked students (this tab only)
  const [bulk, setBulk] = useState(null);         // { rows, title }
  const [busyId, setBusyId] = useState(null);
  const [kind, setKind] = useState('academic');
  const [cls, setCls] = useState('all');
  const [st, setSt] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [pay, setPay] = useState(null);
  const [rc, setRc] = useState(null);
  const rows = state.students.map((s) => ({ s, fees: feesOf(state, s) })).map((x) => ({ ...x, acc: x.fees[kind] })).filter((x) => x.acc.status !== 'na' || x.acc.pays.length);
  const due = (x) => x.acc.balance > 0;
  const list = rows
    .filter((x) => (cls === 'all' || x.s.cls === cls) && (st === 'all' || (st === 'due' ? due(x) : st === 'extra' ? x.acc.extra > 0 : x.acc.status === 'paid')) && (!q || tx(x.s.name).toLowerCase().includes(q.toLowerCase()) || String(x.s.roll) === q.trim()))
    .sort((a, b) => a.s.cls.localeCompare(b.s.cls, undefined, { numeric: true }) || a.s.roll - b.s.roll);
  const sum = (k) => rows.reduce((a, x) => a + x.acc[k], 0);
  const selRows = rows.filter((x) => sel.has(x.s.id));
  const selDue = selRows.filter((x) => x.acc.balance > 0).length;
  const allChecked = list.length > 0 && list.every((x) => sel.has(x.s.id));
  const toggle = (id) => setSel((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSel((o) => { const n = new Set(o); if (allChecked) list.forEach((x) => n.delete(x.s.id)); else list.forEach((x) => n.add(x.s.id)); return n; });
  // ✓ Full Paid: one installment of exactly the remaining balance (up to the target) — one click
  const fullPaid = async (s, acc) => {
    if (acc.balance <= 0) return;
    setBusyId(s.id);
    const p = { id: 'fp' + uid() + uid(), kind, sid: s.id, amount: acc.balance, date: TODAY, mode: 'cash', remarks: t('full_payment_rm'), no: null, year: academicYear(), by: me || null };
    const done = await dispatch({ type: 'FEE_PAY_SAVE', p });
    setBusyId(null);
    if (done) toast(`${t('marked_full')}: ${tx(s.name)} · ${money(acc.balance)}`);
  };
  const setup = feeSetup()[kind];
  const cnt = (k) => rows.filter((x) => (k === 'due' ? due(x) : x.acc.status === k)).length;
  return (
    <div className="space-y-4">
      {state.feeMissing && <Card c="p-4 bg-amber-50 text-amber-900 text-sm flex gap-2 items-start"><Icon n="alert" s={16} />{t('fee_missing')}</Card>}
      <Seg val={kind} on={(k) => { setKind(k); setSt('all'); setSel(new Set()); }} opts={[['academic', t('fk_academic')], ['fund', t('fk_fund')]]} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon={kind === 'fund' ? 'trophy' : 'wallet'} label={t('fee_target') + ' · ' + t('total')} value={money(sum('target'))}
          sub={kind === 'academic' ? `${t('default_is')} ${money(setup.amount)} · ${setup.plan === 'monthly' ? t('plan_monthly') : t('plan_yearly')}` : `${t('default_is')} ${money(setup.amount)}`} />
        <Stat icon="check" label={t('fee_paid')} value={money(sum('paid'))} sub={`${cnt('paid')} ${t('fst_paid').toLowerCase()}`} />
        <Stat icon="alert" label={t('fee_balance')} value={money(sum('balance'))} sub={`${cnt('due')} ${t('students_n')}`} />
        <Stat icon="plus" label={t('fee_extra')} value={money(sum('extra'))} />
      </div>
      <Card c="p-3 sm:p-4 flex flex-col md:flex-row md:flex-wrap gap-3 md:items-center">
        <Seg val={cls} on={setCls} opts={[['all', t('all')], ...classOpts(t)]} />
        <Seg val={st} on={setSt} opts={[['all', t('all')], ['due', t('fee_balance')], ['paid', t('fst_paid')], ['extra', t('fee_extra')]]} />
        <input className="fld md:flex-1 md:min-w-[200px] lg:max-w-xs" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} />
        {canEdit && (
          <Btn c="md:ml-auto !min-h-[44px] whitespace-nowrap" on={() => setBulk({ rows: rows.filter((x) => cls === 'all' || x.s.cls === cls), title: `${t('mark_all_paid')} — ${cls === 'all' ? t('all') : t('cls' + cls)}` })}>
            <Icon n="check" s={16} />{t('mark_all_paid')}
          </Btn>
        )}
      </Card>
      {canEdit && sel.size > 0 && (
        <div className="sticky top-16 z-20 rounded-2xl bg-navy-800 text-white px-4 py-3 flex flex-wrap items-center gap-3 shadow-lg">
          <span className="font-semibold">{sel.size} {t('selected_n')}</span>
          <span className="text-navy-100 text-sm">{t('fee_balance')} {money(selRows.reduce((a, x) => a + x.acc.balance, 0))}</span>
          <span className="flex gap-2 ml-auto">
            <button type="button" onClick={() => setSel(new Set())} className="rounded-xl px-3 min-h-[40px] text-sm font-semibold text-navy-100 hover:bg-navy-700">{t('clear')}</button>
            <button type="button" disabled={!selDue} onClick={() => setBulk({ rows: selRows, title: t('mark_sel_full') })} className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 min-h-[40px] text-sm font-bold disabled:opacity-40 inline-flex items-center gap-1.5"><Icon n="check" s={16} />{t('mark_sel_full')} ({nStud(selDue, t)})</button>
          </span>
        </div>
      )}
      <Card c="overflow-hidden">
        {canEdit && list.length > 0 && (
          <label className="flex md:hidden items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-600 bg-slate-50 border-b border-slate-100">
            <input type="checkbox" className="w-5 h-5 accent-navy-700" checked={allChecked} onChange={toggleAll} aria-label={t('select_all')} />{t('select_all')} ({list.length})
          </label>
        )}
        <div className="hidden md:grid grid-cols-[1fr_90px_90px_90px_90px_auto] gap-3 px-4 py-2 text-xs font-semibold text-slate-500 bg-slate-50 border-b border-slate-100">
          <span className="flex items-center gap-3">{canEdit && <input type="checkbox" className="w-5 h-5 accent-navy-700" checked={allChecked} onChange={toggleAll} aria-label={t('select_all')} title={t('select_all')} />}{t('student_word')}</span><span className="text-right">{t('fee_target')}</span><span className="text-right">{t('fee_paid')}</span><span className="text-right">{t('fee_balance')}</span><span className="text-right">{t('fee_extra')}</span><span className="w-[400px]" />
        </div>
        <ul className="divide-y divide-slate-100">
          {list.map(({ s, fees, acc }) => (
            <li key={s.id} className="p-4 grid grid-cols-1 md:grid-cols-[1fr_84px_84px_84px_84px_auto] gap-2 md:gap-3 md:items-center">
              <div className="flex items-center gap-3 min-w-0">
              {canEdit && <input type="checkbox" className="w-5 h-5 shrink-0 accent-navy-700" checked={sel.has(s.id)} onChange={() => toggle(s.id)} aria-label={`${t('select_word')} ${tx(s.name)}`} />}
              <button type="button" onClick={() => setOpen(s)} className="flex items-center gap-3 min-w-0 text-left">
                <Avatar name={s.name} photo={s.photo} size={40} />
                <span className="min-w-0">
                  <span className="block font-semibold truncate">{tx(s.name)}</span>
                  <span className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">{t('cls' + s.cls)} · {t('roll')} {s.roll} <FeeBadge st={acc.status} />{acc.own && <span>· {t('own_target')}</span>}</span>
                </span>
              </button>
              </div>
              <div className="grid grid-cols-4 md:contents text-sm tabular-nums">
                {[['fee_target', acc.target, 'text-navy-900'], ['fee_paid', acc.paid, 'text-emerald-700'], ['fee_balance', acc.balance, acc.balance ? 'text-rose-700' : 'text-slate-400'], ['fee_extra', acc.extra, acc.extra ? 'text-violet-700' : 'text-slate-400']].map(([k, v, c]) => (
                  <span key={k} className={'md:text-right font-bold ' + c}><span className="md:hidden block text-[11px] font-semibold text-slate-500">{t(k)}</span>{money(v)}</span>
                ))}
              </div>
              <div className="flex items-center gap-2 flex-wrap md:justify-end md:w-[400px] lg:flex-nowrap">
                {canEdit && acc.balance > 0 && (
                  <button type="button" disabled={busyId === s.id} onClick={() => fullPaid(s, acc)} title={`${t('full_paid_btn')} — ${money(acc.balance)}`} aria-label={`${t('full_paid_btn')} — ${tx(s.name)} ${money(acc.balance)}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 min-h-[36px] text-xs font-bold disabled:opacity-50"><Icon n="check" s={14} />{t('full_paid_btn')}</button>
                )}
                {canEdit && <Btn kind="ghost" c="!min-h-[36px] !px-3 text-xs whitespace-nowrap" on={() => setPay(s)}><Icon n="plus" s={14} />{t('add_pay')}</Btn>}
                <Btn kind="ghost" c="!min-h-[36px] !px-3 text-xs whitespace-nowrap" on={() => setOpen(s)}><Icon n="receipt" s={14} />{t('pay_history')} ({acc.pays.length})</Btn>
                {canEdit && acc.balance > 0 && <WaBtn small phone={waNumber(s)} label="" text={feeMsg(lang, s, { [kind]: fees[kind] })} />}
              </div>
            </li>
          ))}
        </ul>
        {!list.length && <Empty />}
      </Card>
      <p className="text-xs text-slate-500">{t('fees_help')}</p>
      {open && <StudentFees s={open} onClose={() => setOpen(null)} />}
      {pay && <PayForm s={pay} kind={kind} onClose={() => setPay(null)} onSaved={(p) => { setPay(null); setRc(p.id); }} />}
      {rc && <ReceiptModal id={rc} onClose={() => setRc(null)} />}
      {bulk && <BulkPayModal kind={kind} rows={bulk.rows} title={bulk.title} onClose={(done) => { setBulk(null); if (done) setSel(new Set()); }} />}
    </div>
  );
}
