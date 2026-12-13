// "Are you sure?" dialog for deleting something, with a list of what goes with it.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Btn, Modal } from './ui.jsx';
import { useApp } from '../context.js';

export function ConfirmDelete({ title, question, details = [], note, confirmLabel, onConfirm, onClose }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const ok = await onConfirm();
    setBusy(false);
    if (ok !== false) onClose();
  };
  const shown = details.filter(([, n]) => n);
  return (
    <Modal open onClose={busy ? () => {} : onClose} title={title}>
      <div className="space-y-4">
        <div className="flex gap-3 items-start">
          <span className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 grid place-items-center shrink-0"><Icon n="trash" s={20} /></span>
          <p className="text-[15px] font-semibold text-navy-900 pt-2.5">{question}</p>
        </div>
        {shown.length > 0 && (
          <div className="rounded-xl bg-rose-50 ring-1 ring-rose-100 p-3 text-sm text-rose-900">
            <div className="font-semibold mb-1">{t('also_removed')}</div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
              {shown.map(([label, n]) => <li key={label} className="flex justify-between gap-2"><span>{label}</span><b className="tabular-nums">{n}</b></li>)}
            </ul>
          </div>
        )}
        {note && <p className="text-xs text-slate-500">{note}</p>}
        <p className="text-xs text-slate-500">{t('cannot_undo')}</p>
        <div className="flex justify-end gap-2">
          <Btn kind="ghost" on={onClose} disabled={busy}>{t('cancel')}</Btn>
          <Btn kind="delete" on={go} disabled={busy}><Icon n="trash" s={16} />{busy ? t('deleting') : confirmLabel || t('del')}</Btn>
        </div>
      </div>
    </Modal>
  );
}

// const [ask, dialog] = useConfirm();  …  ask(question, async () => …)  …  {dialog}
// Opens the "Are you sure?" dialog; run() is called only after "Delete" is pressed.
export function useConfirm() {
  const { t } = useApp();
  const [c, setC] = useState(null);
  const ask = (question, run, opts = {}) => setC({ question, run, ...opts });
  const dialog = c && (
    <ConfirmDelete title={c.title || t('del')} question={c.question} details={c.details} note={c.note} confirmLabel={c.confirmLabel}
      onClose={() => setC(null)} onConfirm={async () => { const r = await c.run(); return r !== false && r !== null; }} />
  );
  return [ask, dialog];
}
