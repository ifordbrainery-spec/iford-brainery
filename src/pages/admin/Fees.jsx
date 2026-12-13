// Fee management: Academic Fee and SPARENZA Fest Fund, kept completely separate.
// Each student row shows Target · Paid · Balance (and Extra); open it to add, edit or delete
// installments and to change the student's own target / plan.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { FeeBadge, PayForm, ReceiptModal, StudentFees } from '../../components/fees.jsx';
import { Avatar, Btn, Card, Empty, Seg, Stat, WaBtn } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { classOpts, feeSetup } from '../../lib/school.js';
import { feeMsg } from '../../lib/messages.js';
import { waNumber } from '../../lib/students.js';
import { money } from '../../lib/utils.js';
import { feesOf } from '../../store/selectors.js';

export function Fees() {
  const { state, t, tx, lang, canEdit } = useApp();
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
  const setup = feeSetup()[kind];
  const cnt = (k) => rows.filter((x) => (k === 'due' ? due(x) : x.acc.status === k)).length;
  return (
    <div className="space-y-4">
      {state.feeMissing && <Card c="p-4 bg-amber-50 text-amber-900 text-sm flex gap-2 items-start"><Icon n="alert" s={16} />{t('fee_missing')}</Card>}
      <Seg val={kind} on={(k) => { setKind(k); setSt('all'); }} opts={[['academic', t('fk_academic')], ['fund', t('fk_fund')]]} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon={kind === 'fund' ? 'trophy' : 'wallet'} label={t('fee_target') + ' · ' + t('total')} value={money(sum('target'))}
          sub={kind === 'academic' ? `${t('default_is')} ${money(setup.amount)} · ${setup.plan === 'monthly' ? t('plan_monthly') : t('plan_yearly')}` : `${t('default_is')} ${money(setup.amount)}`} />
        <Stat icon="check" label={t('fee_paid')} value={money(sum('paid'))} sub={`${cnt('paid')} ${t('fst_paid').toLowerCase()}`} />
        <Stat icon="alert" label={t('fee_balance')} value={money(sum('balance'))} sub={`${cnt('due')} ${t('students_n')}`} />
        <Stat icon="plus" label={t('fee_extra')} value={money(sum('extra'))} />
      </div>
      <Card c="p-3 sm:p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <Seg val={cls} on={setCls} opts={[['all', t('all')], ...classOpts(t)]} />
        <Seg val={st} on={setSt} opts={[['all', t('all')], ['due', t('fee_balance')], ['paid', t('fst_paid')], ['extra', t('fee_extra')]]} />
        <input className="fld lg:max-w-xs" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} />
      </Card>
      <Card c="overflow-hidden">
        <div className="hidden md:grid grid-cols-[1fr_90px_90px_90px_90px_auto] gap-3 px-4 py-2 text-xs font-semibold text-slate-500 bg-slate-50 border-b border-slate-100">
          <span>{t('student_word')}</span><span className="text-right">{t('fee_target')}</span><span className="text-right">{t('fee_paid')}</span><span className="text-right">{t('fee_balance')}</span><span className="text-right">{t('fee_extra')}</span><span className="w-[220px]" />
        </div>
        <ul className="divide-y divide-slate-100">
          {list.map(({ s, fees, acc }) => (
            <li key={s.id} className="p-4 grid grid-cols-1 md:grid-cols-[1fr_90px_90px_90px_90px_auto] gap-2 md:gap-3 md:items-center">
              <button type="button" onClick={() => setOpen(s)} className="flex items-center gap-3 min-w-0 text-left">
                <Avatar name={s.name} photo={s.photo} size={40} />
                <span className="min-w-0">
                  <span className="block font-semibold truncate">{tx(s.name)}</span>
                  <span className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">{t('cls' + s.cls)} · {t('roll')} {s.roll} <FeeBadge st={acc.status} />{acc.own && <span>· {t('own_target')}</span>}</span>
                </span>
              </button>
              <div className="grid grid-cols-4 md:contents text-sm tabular-nums">
                {[['fee_target', acc.target, 'text-navy-900'], ['fee_paid', acc.paid, 'text-emerald-700'], ['fee_balance', acc.balance, acc.balance ? 'text-rose-700' : 'text-slate-400'], ['fee_extra', acc.extra, acc.extra ? 'text-violet-700' : 'text-slate-400']].map(([k, v, c]) => (
                  <span key={k} className={'md:text-right font-bold ' + c}><span className="md:hidden block text-[11px] font-semibold text-slate-500">{t(k)}</span>{money(v)}</span>
                ))}
              </div>
              <div className="flex items-center gap-2 flex-wrap md:justify-end md:w-[220px]">
                {canEdit && <Btn c="!min-h-[36px] !px-3 text-xs" on={() => setPay(s)}><Icon n="plus" s={14} />{t('add_pay')}</Btn>}
                <Btn kind="ghost" c="!min-h-[36px] !px-3 text-xs" on={() => setOpen(s)}><Icon n="receipt" s={14} />{t('pay_history')} ({acc.pays.length})</Btn>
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
    </div>
  );
}
