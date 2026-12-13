// Teacher remarks about a student. Staff can ✏️ edit and 🗑 delete each remark (parents only read them).
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Btn, Empty } from './ui.jsx';
import { useConfirm } from './ConfirmDelete.jsx';
import { useApp, useFmt } from '../context.js';

export function Remarks({ sid, limit, editable }) {
  const { state, dispatch, t, tx, toast, role, canEdit } = useApp();
  const f = useFmt();
  const [edit, setEdit] = useState(null); // { id, text }
  const [ask, confirmDialog] = useConfirm();
  const staff = editable ?? (role === 'admin' && canEdit);
  const l = state.remarks.filter((r) => r.sid === sid).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit || 99);
  const save = async () => {
    const text = edit.text.trim();
    if (!text) return;
    const r = state.remarks.find((x) => x.id === edit.id);
    if (await dispatch({ type: 'REMARK_SAVE', r: { ...r, text } })) { toast(t('saved')); setEdit(null); }
  };
  const del = (r) => ask(`${t('del_remark_q')} “${tx(r.text).slice(0, 60)}”?`, async () => {
    const ok = await dispatch({ type: 'REMARK_DEL', id: r.id });
    if (ok) toast(t('removed'));
    return !!ok;
  }, { title: t('del_remark') });
  return l.length ? (
    <ul className="space-y-3">
      {l.map((r) => (
          <li key={r.id} className="rounded-xl bg-slate-50 p-3.5">
            {edit?.id === r.id ? (
              <div className="space-y-2">
                <textarea className="fld" rows="2" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} aria-label={t('edit_remark')} autoFocus />
                <div className="flex gap-2 justify-end"><Btn kind="ghost" c="!min-h-[36px]" on={() => setEdit(null)}>{t('cancel')}</Btn><Btn c="!min-h-[36px]" disabled={!edit.text.trim()} on={save}>{t('save')}</Btn></div>
              </div>
            ) : (
              <div className="flex gap-2 items-start">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-800">{tx(r.text)}</p>
                  <div className="text-xs text-slate-500 mt-1.5">{tx(r.by)} · {f.d(r.date)}</div>
                </div>
                {staff && (
                  <span className="flex gap-1 shrink-0">
                    <button type="button" onClick={() => setEdit({ id: r.id, text: tx(r.text) })} title={t('edit')} aria-label={t('edit_remark')} className="w-9 h-9 rounded-xl grid place-items-center text-slate-400 hover:text-navy-700 hover:bg-white"><Icon n="edit" s={15} /></button>
                    <button type="button" onClick={() => del(r)} title={t('del')} aria-label={t('del_remark')} className="w-9 h-9 rounded-xl grid place-items-center text-slate-400 hover:text-rose-600 hover:bg-white"><Icon n="trash" s={15} /></button>
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
      {confirmDialog}
    </ul>
  ) : (<Empty />);
}
