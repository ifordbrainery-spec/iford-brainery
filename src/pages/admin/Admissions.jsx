import { admissionYear } from '../../lib/school.js';
import { useState } from 'react';
import { ApplyForm } from '../../components/ApplyForm.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty, Modal, SBadge, STK } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { useConfirm } from '../../components/ConfirmDelete.jsx';

export function Admissions() {
  const { state, dispatch, t, tx, toast, canEdit } = useApp();
  const f = useFmt();
  const [fl, setFl] = useState("all");
  const [nw, setNw] = useState(false);
  const [edit, setEdit] = useState(null);
  const [ask, confirmDialog] = useConfirm();
  const del = (a) => ask(`${t('del_app_q')} “${tx(a.name)}”?`, async () => {
    const ok = await dispatch({ type: 'APP_DEL', id: a.id });
    if (ok) toast(t('removed'));
    return !!ok;
  }, { title: t('del_app'), note: a.enrolled ? t('del_app_enrolled') : null });
  const c = {};
  // only applications for the active admission year (Settings)
  const yearApps = state.applicants.filter((a) => String(a.year || admissionYear()) === String(admissionYear()));
  yearApps.forEach((a) => c[a.status] = (c[a.status] || 0) + 1);
  const list = yearApps.filter((a) => fl === "all" || a.status === fl);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {["applied", "interview", "admitted", "waiting"].map((k) => (
            <button key={k} onClick={() => setFl(fl === k ? "all" : k)} className={"text-left bg-white rounded-2xl border p-4 transition " + (fl === k ? "border-navy-500 ring-2 ring-navy-100" : "border-slate-200/80 hover:border-navy-300")}>
              <div className="text-3xl font-extrabold text-navy-900">{c[k] || 0}</div>
              <div className="mt-1"><SBadge st={k} /></div>
            </button>
          ))}
      </div>
      <Card c="overflow-hidden">
        <div className="p-4 flex flex-wrap gap-3 items-center justify-between border-b border-slate-100">
          <h3 className="font-bold text-navy-900">{t("n_adm")} · {list.length}</h3>
          {canEdit && <Btn on={() => setNw(true)}><Icon n="plus" s={16} />{t("new_app")}</Btn>}
        </div>
        <ul className="divide-y divide-slate-100">
          {list.map((a) => (
              <li key={a.id} className="p-4 grid gap-3 md:grid-cols-[1.4fr_1fr_auto] md:items-center">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={a.name} size={42} />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{tx(a.name)}</div>
                    <div className="text-xs text-slate-500">{t("apply_cls")}: {t("cls" + a.cls)} · {a.prev}</div>
                  </div>
                </div>
                <div className="text-sm text-slate-600">
                  <div>{tx(a.parent)} · {a.phone}</div>
                  <div className="text-xs text-slate-500">{t("applied_on")}: {f.d(a.date)}</div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {canEdit && (
                    <span className="flex gap-1 order-last md:order-none">
                      <button type="button" onClick={() => setEdit(a)} title={t('edit')} aria-label={`${t('edit')} — ${tx(a.name)}`} className="w-10 h-10 rounded-xl grid place-items-center text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>
                      <button type="button" onClick={() => del(a)} title={t('del')} aria-label={`${t('del')} — ${tx(a.name)}`} className="w-10 h-10 rounded-xl grid place-items-center text-slate-500 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={16} /></button>
                    </span>
                  )}
                  {a.enrolled ? (<Badge k="green"><Icon n="check" s={12} />{t("enrolled")}</Badge>) : !canEdit ? <SBadge st={a.status} /> : (
                      <span className="contents">
                        <select aria-label={t("status")} className="fld !w-auto !min-h-[40px] !py-1.5 text-sm" value={a.status} onChange={(e) => dispatch({ type: "APP_ST", id: a.id, status: e.target.value })}>
                          {["applied", "interview", "admitted", "waiting"].map((k) => (<option key={k} value={k}>{t(STK[k])}</option>))}
                        </select>
                        <Btn c="!min-h-[40px]" on={() => {
                            dispatch({ type: "ENROLL", id: a.id });
                            toast(t("enrolled"));
                          }}>
                          <Icon n="userPlus" s={16} />
                          {t("approve")}
                        </Btn>
                      </span>
                    )}
                </div>
              </li>
            ))}
        </ul>
        {!list.length && (<Empty />)}
      </Card>
      <Modal open={nw} onClose={() => setNw(false)} title={t("app_form_t")} wide><ApplyForm /></Modal>
      {edit && <Modal open onClose={() => setEdit(null)} title={`${t("edit_app")} — ${tx(edit.name)}`} wide><ApplyForm app={edit} onDone={() => setEdit(null)} /></Modal>}
      {confirmDialog}
    </div>
  );
}
