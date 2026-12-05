import { useState } from 'react';
import { Icon } from '../components/Icon.jsx';
import { Avatar, Btn, Field, Modal } from '../components/ui.jsx';
import { useApp } from '../context.js';
import { PATRON_ROLES, ROLES } from '../data/constants.js';
import { uid } from '../lib/utils.js';

export function Committee() {
  const { state, dispatch, role, canManage, t, tx } = useApp();
  const [ed, setEd] = useState(null);
  const admin = role === "admin" && canManage;
  const by = (r) => state.committee.filter((m) => m.role === r);
  const chief = by("chief");
  const Mem = ({ m, big }) => (
    <div className={"relative bg-white rounded-2xl border border-slate-200/80 p-5 flex " + (big ? "flex-col sm:flex-row gap-5 items-center sm:items-start text-center sm:text-left" : "flex-col items-center text-center gap-3")}>
      <Avatar name={m.name} photo={m.photo} size={big ? 112 : 84} />
      <div className="min-w-0">
        <div className="text-[11px] font-bold text-amber-700 bg-amber-50 rounded-full px-2.5 py-0.5 inline-block">
          {t("rk_" + m.role)}
        </div>
        <div className={"font-extrabold text-navy-900 mt-1.5 " + (big ? "text-2xl" : "text-base")}>
          {tx(m.name)}
        </div>
        {m.msg && tx(m.msg) && (<p className={"text-slate-600 mt-2 " + (big ? "text-base" : "text-sm")}>“{tx(m.msg)}”</p>)}
        {m.phone && (
            <a href={"tel:" + m.phone.replace(/\s/g, "")} className="inline-flex items-center gap-1.5 text-sm text-navy-600 font-semibold mt-2">
              <Icon n="phone" s={14} />
              {m.phone}
            </a>
          )}
      </div>
      {admin && (
          <div className="absolute top-2 right-2 flex">
            <button onClick={() => setEd(m)} aria-label={t("edit")} className="w-10 h-10 grid place-items-center rounded-xl text-slate-400 hover:text-navy-700 hover:bg-slate-100">
              <Icon n="edit" s={16} />
            </button>
            <button onClick={() => dispatch({ type: "DEL_MEMBER", id: m.id })} aria-label={t("del")} className="w-10 h-10 grid place-items-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50">
              <Icon n="trash" s={16} />
            </button>
          </div>
        )}
    </div>
  );
  const Grid = ({ roles }) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {roles.flatMap((r) => by(r)).map((m) => (<Mem key={m.id} m={m} />))}
    </div>
  );
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-navy-800 text-white p-6 sm:p-10">
        <svg className="absolute right-0 bottom-0 h-full opacity-[.13]" viewBox="0 0 200 200" aria-hidden="true">
          <path d="M85 200 95 70h10l10 130z" fill="#fff" />
          <path d="M88 70h24l-4-14H92z" fill="#fff" />
          <circle cx="100" cy="42" r="12" fill="#ffd166" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M100 42 L${100 + Math.cos(i * 0.55 + 3.4) * 120} ${42 + Math.sin(i * 0.55 + 3.4) * 120}`} stroke="#ffd166" strokeWidth="3" />
            ))}
        </svg>
        <div className="relative max-w-2xl">
          <div className="text-navy-200 font-semibold text-sm">{t("app")}</div>
          <h2 className="text-3xl sm:text-[42px] leading-[1.1] font-extrabold mt-2 text-balance">
            {t("n_comm")}
          </h2>
          <p className="text-navy-100 mt-3 text-lg">{t("comm_intro")}</p>
          {admin && (
              <button onClick={() => setEd({ id: uid(), role: "exec", name: { en: "", ml: "" }, phone: "", photo: null, msg: { en: "", ml: "" }, isNew: true })} className="mt-5 inline-flex items-center gap-2 bg-white text-navy-800 font-semibold rounded-xl px-4 min-h-[44px]">
                <Icon n="plus" s={16} />
                {t("add_member")}
              </button>
            )}
        </div>
      </div>
      <section>
        <h3 className="text-xl font-extrabold text-navy-900 mb-3">{t("patron")}</h3>
        <div className="space-y-4">
          {chief.map((m) => (<Mem key={m.id} m={m} big />))}
          <Grid roles={["patron", "advisor"]} />
        </div>
      </section>
      <section>
        <h3 className="text-xl font-extrabold text-navy-900 mb-3">{t("management")}</h3>
        <div className="space-y-4">
          <Grid roles={["president", "secretary", "treasurer", "principal", "director"]} />
          <Grid roles={["exec"]} />
        </div>
      </section>
      <p className="text-xs text-slate-400">{t("sample")}</p>
      {ed && (<MemberForm m={ed} onClose={() => setEd(null)} />)}
    </div>
  );
}

export function MemberForm({ m, onClose }) {
  const { dispatch, t, toast } = useApp();
  const n = typeof m.name === "object" ? m.name : { en: m.name, ml: m.name };
  const ms = m.msg && typeof m.msg === "object" ? m.msg : { en: m.msg || "", ml: m.msg || "" };
  const [fm, setFm] = useState({ role: m.role, en: n.en, ml: n.ml, phone: m.phone || "", men: ms.en || "", mml: ms.ml || "", photo: m.photo });
  const set = (k, v) => setFm({ ...fm, [k]: v });
  const onPhoto = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => set("photo", r.result);
    r.readAsDataURL(file);
  };
  const save = (e) => {
    e.preventDefault();
    if (!fm.en.trim() && !fm.ml.trim()) return;
    dispatch({ type: "MEMBER", m: { id: m.id, role: fm.role, name: { en: fm.en.trim() || fm.ml.trim(), ml: fm.ml.trim() || fm.en.trim() }, phone: fm.phone.trim(), photo: fm.photo, msg: fm.men.trim() || fm.mml.trim() ? { en: fm.men.trim() || fm.mml.trim(), ml: fm.mml.trim() || fm.men.trim() } : null } });
    toast(t("saved"));
    onClose();
  };
  return (
    <Modal open={true} onClose={onClose} title={m.isNew ? t("add_member") : t("edit")}>
      <form onSubmit={save} className="space-y-3.5">
        <div className="flex items-center gap-4">
          <Avatar name={fm.en || fm.ml || "?"} photo={fm.photo} size={64} />
          <label className="inline-flex items-center gap-2 rounded-xl ring-1 ring-slate-200 px-4 min-h-[44px] text-sm font-semibold text-navy-700 cursor-pointer hover:bg-slate-50">
            <Icon n="camera" s={16} />
            {t("upload")}
            <input type="file" accept="image/*" className="sr-only" onChange={onPhoto} />
          </label>
        </div>
        <Field label={t("role")}>
          <select className="fld" value={fm.role} onChange={(e) => set("role", e.target.value)}>
            <optgroup label={t("patron")}>
              {PATRON_ROLES.map((r) => (<option key={r} value={r}>{t("rk_" + r)}</option>))}
            </optgroup>
            <optgroup label={t("management")}>
              {ROLES.filter((r) => !PATRON_ROLES.includes(r)).map((r) => (<option key={r} value={r}>{t("rk_" + r)}</option>))}
            </optgroup>
          </select>
        </Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t("name_ml")}>
            <input className="fld" value={fm.ml} onChange={(e) => set("ml", e.target.value)} />
          </Field>
          <Field label={t("name_en")}>
            <input className="fld" value={fm.en} onChange={(e) => set("en", e.target.value)} />
          </Field>
        </div>
        <Field label={t("phone")}>
          <input type="tel" className="fld" value={fm.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label={t("msg_ml")}>
          <textarea rows="2" className="fld" value={fm.mml} onChange={(e) => set("mml", e.target.value)} />
        </Field>
        <Field label={t("msg_en")}>
          <textarea rows="2" className="fld" value={fm.men} onChange={(e) => set("men", e.target.value)} />
        </Field>
        <div className="flex gap-2 justify-end pt-1">
          <Btn kind="ghost" on={onClose}>{t("cancel")}</Btn>
          <Btn type="submit">{t("save")}</Btn>
        </div>
      </form>
    </Modal>
  );
}
