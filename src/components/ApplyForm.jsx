import { admissionYear, classIds } from '../lib/school.js';
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Btn, Field } from './ui.jsx';
import { useApp } from '../context.js';
import { TODAY, uid } from '../lib/utils.js';

// app = an existing application to edit (staff, ✏️ on the 2027 admissions page); otherwise a new one
export function ApplyForm({ onDone, app }) {
  const { dispatch, t, tx, toast } = useApp();
  const blank = { name: "", cls: classIds()[0] || "", prev: "", dob: "", parent: "", phone: "", address: "" };
  const [fm, setFm] = useState(() => (app ? { name: tx(app.name), cls: app.cls, prev: app.prev || "", dob: app.dob || "", parent: tx(app.parent), phone: app.phone || "", address: tx(app.address) } : blank));
  const [err, setErr] = useState({});
  const [ok, setOk] = useState(false);
  const set = (k, v) => setFm({ ...fm, [k]: v });
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    ["name", "prev", "dob", "parent", "phone", "address"].forEach((k) => {
      if (!String(fm[k] || "").trim()) er[k] = t("required");
    });
    if (fm.phone && fm.phone.replace(/\D/g, "").length < 10) er.phone = t("required");
    setErr(er);
    if (Object.keys(er).length) return;
    if (app) {
      const saved = await dispatch({ type: "APP_SAVE", app: { ...app, ...fm, name: fm.name.trim(), parent: fm.parent.trim(), address: fm.address.trim(), prev: fm.prev.trim() } });
      if (saved) { toast(t("saved")); onDone && onDone(); }
      return;
    }
    const done = await dispatch({ type: "APP", app: { id: "a" + uid(), ...fm, name: fm.name.trim(), status: "applied", date: TODAY, enrolled: null, year: admissionYear() } });
    if (!done) return;
    setFm(blank);
    setOk(true);
    toast(t("app_ok"));
    onDone && onDone();
  };
  return (
    <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4" noValidate>
      {ok && (
          <div className="sm:col-span-2 rounded-xl bg-emerald-50 text-emerald-800 p-3 text-sm font-medium flex gap-2 items-center">
            <Icon n="check" s={16} />
            {t("app_ok")}
          </div>
        )}
      <Field label={t("child_name") + " *"} err={err.name}>
        <input className="fld" value={fm.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
      </Field>
      <Field label={t("apply_cls") + " *"}>
        <select className="fld" value={fm.cls} onChange={(e) => set("cls", e.target.value)}>
          {classIds().map((c) => <option key={c} value={c}>{t("cls" + c)}</option>)}
        </select>
      </Field>
      <Field label={t("prev_school") + " *"} err={err.prev}>
        <input className="fld" value={fm.prev} onChange={(e) => set("prev", e.target.value)} />
      </Field>
      <Field label={t("dob") + " *"} err={err.dob}>
        <input type="date" className="fld" value={fm.dob} max={TODAY} onChange={(e) => set("dob", e.target.value)} />
      </Field>
      <Field label={t("parent_name") + " *"} err={err.parent}>
        <input className="fld" value={fm.parent} onChange={(e) => set("parent", e.target.value)} />
      </Field>
      <Field label={t("phone") + " *"} err={err.phone}>
        <input type="tel" inputMode="tel" className="fld" placeholder="+91 " value={fm.phone} onChange={(e) => set("phone", e.target.value)} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t("address") + " *"} err={err.address}>
          <textarea rows="2" className="fld" value={fm.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Btn type="submit" c="w-full sm:w-auto"><Icon n="check" s={16} />{app ? t("save") : t("submit")}</Btn>
      </div>
    </form>
  );
}
