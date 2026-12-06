// Admin → Settings: classes, admission year, subjects and fee categories — no code changes needed.
// Rules: a class with students can't be deleted; a subject with marks / a fee category with payments
// is archived instead of deleted, so old results and receipts keep their names.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Btn, Card, Empty, Field, H, Modal, Seg } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { CURM, FEE_MONTHS } from '../../data/constants.js';
import { classList } from '../../lib/school.js';
import { money } from '../../lib/utils.js';

const slug = (v) => String(v || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);

function Row({ title, sub, badges, onEdit, onDelete, delLabel, armed }) {
  const { t } = useApp();
  return (
    <li className="py-3 flex items-center gap-3">
      <span className="flex-1 min-w-0">
        <span className="block font-semibold text-slate-800 truncate">{title}</span>
        {sub && <span className="block text-xs text-slate-500 truncate">{sub}</span>}
      </span>
      {badges}
      <button onClick={onEdit} aria-label={t('edit')} title={t('edit')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>
      {onDelete && (
        <button onClick={onDelete} title={delLabel} aria-label={delLabel} className={'h-10 rounded-xl grid place-items-center shrink-0 ' + (armed ? 'px-3 bg-rose-600 text-white text-xs font-semibold' : 'w-10 text-slate-500 hover:text-rose-600 hover:bg-rose-50')}>
          {armed ? t('reset2') : <Icon n="trash" s={16} />}
        </button>
      )}
    </li>
  );
}

// two-tap delete helper
function useArm() {
  const [armed, setArmed] = useState(null);
  const tap = (id, run) => {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? null : a)), 3000); return; }
    setArmed(null); run();
  };
  return [armed, tap];
}

const NameFields = ({ f, set, errs, t }) => (
  <>
    <Field label={t('name_en') + ' *'} err={errs.en}><input className="fld" value={f.en} onChange={(e) => set('en', e.target.value)} /></Field>
    <Field label={t('name_ml')}><input className="fld" value={f.ml} onChange={(e) => set('ml', e.target.value)} /></Field>
  </>
);

/* ---------------- classes ---------------- */
function ClassForm({ c, onClose }) {
  const { state, dispatch, t, toast } = useApp();
  const creating = !c;
  const [f, setF] = useState({ id: c?.id || '', en: c?.name?.en || '', ml: c?.name?.ml || '', sort: String(c?.sort ?? '') });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    const id = creating ? f.id.trim() : c.id;
    const er = {};
    if (!/^[A-Za-z0-9-]{1,12}$/.test(id)) er.id = t('code_rule');
    else if (creating && state.classes.some((x) => x.id === id)) er.id = t('code_taken');
    if (!f.en.trim()) er.en = t('required');
    setErrs(er);
    if (Object.keys(er).length) return;
    const sort = f.sort === '' ? (parseInt(id, 10) || state.classes.length + 1) : +f.sort;
    const done = await dispatch({ type: 'CLASS_SAVE', c: { id, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, sort } });
    if (done) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={creating ? t('add_class') : t('edit_class')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <Field label={t('class_code') + ' *'} err={errs.id}>
          <input className="fld disabled:bg-slate-50" value={f.id} disabled={!creating} placeholder="8" onChange={(e) => set('id', e.target.value)} />
        </Field>
        {creating && <p className="text-xs text-slate-500 -mt-2">{t('class_code_help')}</p>}
        <div className="grid sm:grid-cols-2 gap-3"><NameFields f={f} set={set} errs={errs} t={t} /></div>
        <Field label={t('sort_order')}><input inputMode="numeric" className="fld" value={f.sort} onChange={(e) => set('sort', e.target.value.replace(/\D/g, ''))} /></Field>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

function Classes() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [edit, setEdit] = useState(undefined);
  const [armed, tap] = useArm();
  const list = classList();
  return (
    <Card c="p-5">
      <H right={<Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_class')}</Btn>}>{t('classes')}</H>
      <ul className="divide-y divide-slate-100">
        {list.map((c) => {
          const n = state.students.filter((s) => s.cls === c.id).length;
          return (
            <Row key={c.id} title={tx(c.name)} sub={`${t('class_code')}: ${c.id}`} armed={armed === c.id}
              badges={<Badge k={n ? 'blue' : 'gray'}>{n} {t('students_n')}</Badge>}
              onEdit={() => setEdit(c)} delLabel={t('del')}
              onDelete={() => (n ? toast(t('class_has_students')) : tap(c.id, async () => { if (await dispatch({ type: 'CLASS_DEL', id: c.id })) toast(t('removed')); }))} />
          );
        })}
      </ul>
      {!list.length && <Empty />}
      {edit !== undefined && <ClassForm c={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

/* ---------------- admission year ---------------- */
function AdmissionYear() {
  const { state, dispatch, t, toast } = useApp();
  const [y, setY] = useState(String(state.settings.admission_year || ''));
  const ok = /^20\d{2}$/.test(y);
  const save = async () => { if (ok && await dispatch({ type: 'SETTING_SAVE', key: 'admission_year', value: +y })) toast(t('saved')); };
  return (
    <Card c="p-5">
      <H>{t('adm_year')}</H>
      <p className="text-sm text-slate-500 mb-3">{t('adm_year_help')}</p>
      <div className="flex gap-2 items-start">
        <input inputMode="numeric" maxLength={4} className="fld !w-32 text-lg font-bold" value={y} onChange={(e) => setY(e.target.value.replace(/\D/g, ''))} aria-label={t('adm_year')} />
        <Btn on={save} disabled={!ok || +y === +state.settings.admission_year}>{t('save')}</Btn>
      </div>
    </Card>
  );
}

/* ---------------- subjects ---------------- */
function SubjectForm({ sj, onClose }) {
  const { state, dispatch, t, toast } = useApp();
  const creating = !sj;
  const [f, setF] = useState({ en: sj?.name?.en || '', ml: sj?.name?.ml || '' });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    if (!f.en.trim()) { setErrs({ en: t('required') }); return; }
    const list = state.settings.subjects || [];
    let next;
    if (creating) {
      let id = slug(f.en) || 'sub'; let i = 2;
      while (list.some((x) => x.id === id)) id = slug(f.en) + '_' + i++;
      next = [...list, { id, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() } }];
    } else next = list.map((x) => (x.id === sj.id ? { ...x, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, active: true } : x));
    if (await dispatch({ type: 'SETTING_SAVE', key: 'subjects', value: next })) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={creating ? t('add_subject') : t('edit_subject')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <div className="grid sm:grid-cols-2 gap-3"><NameFields f={f} set={set} errs={errs} t={t} /></div>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

function Subjects() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [edit, setEdit] = useState(undefined);
  const [armed, tap] = useArm();
  const all = state.settings.subjects || [];
  const used = (id) => Object.values(state.marks).some((ex) => Object.values(ex).some((m) => m[id] != null));
  const remove = (sj) => tap(sj.id, async () => {
    // has marks → archive (hidden from new exams, old results keep the name); otherwise delete
    const next = used(sj.id) ? all.map((x) => (x.id === sj.id ? { ...x, active: false } : x)) : all.filter((x) => x.id !== sj.id);
    if (await dispatch({ type: 'SETTING_SAVE', key: 'subjects', value: next })) toast(used(sj.id) ? t('archived') : t('removed'));
  });
  const restore = async (sj) => { if (await dispatch({ type: 'SETTING_SAVE', key: 'subjects', value: all.map((x) => (x.id === sj.id ? { ...x, active: true } : x)) })) toast(t('saved')); };
  return (
    <Card c="p-5">
      <H right={<Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_subject')}</Btn>}>{t('subjects_t')}</H>
      <ul className="divide-y divide-slate-100">
        {all.map((sj) => (
          <Row key={sj.id} title={tx(sj.name)} sub={sj.name?.ml && sj.name?.en ? `${sj.name.en} · ${sj.name.ml}` : null} armed={armed === sj.id}
            badges={sj.active === false ? <button onClick={() => restore(sj)} className="text-xs font-semibold text-navy-600 px-2 min-h-[36px]">{t('archived')} · {t('restore')}</button> : null}
            onEdit={() => setEdit(sj)} delLabel={t('del')} onDelete={sj.active === false ? null : () => remove(sj)} />
        ))}
      </ul>
      {!all.length && <Empty />}
      <p className="text-xs text-slate-500 mt-3">{t('subject_help')}</p>
      {edit !== undefined && <SubjectForm sj={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

/* ---------------- fee categories ---------------- */
function FeeForm({ fc, onClose }) {
  const { state, dispatch, t, toast } = useApp();
  const fmt = useFmt();
  const creating = !fc;
  const classes = classList();
  const [f, setF] = useState({
    en: fc?.name?.en || '', ml: fc?.name?.ml || '', kind: fc?.kind || 'monthly', from: fc ? fc.from || FEE_MONTHS[0] : CURM,
    amounts: Object.fromEntries(classes.map((c) => [c.id, String(fc?.amounts?.[c.id] ?? '')])),
  });
  const [errs, setErrs] = useState({});
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    if (!f.en.trim()) { setErrs({ en: t('required') }); return; }
    const amounts = Object.fromEntries(Object.entries(f.amounts).filter(([, v]) => +v > 0).map(([k, v]) => [k, +v]));
    const list = state.settings.fee_categories || [];
    let next;
    if (creating) {
      let id = slug(f.en) || 'fee'; let i = 2;
      while (list.some((x) => x.id === id)) id = slug(f.en) + '_' + i++;
      next = [...list, { id, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, kind: f.kind, amounts, ...(f.kind === 'monthly' ? { from: f.from } : {}) }];
    } else next = list.map((x) => (x.id === fc.id ? { ...x, name: { en: f.en.trim(), ml: f.ml.trim() || f.en.trim() }, kind: f.kind, amounts, active: true, ...(f.kind === 'monthly' ? { from: f.from } : {}) } : x));
    if (await dispatch({ type: 'SETTING_SAVE', key: 'fee_categories', value: next })) { toast(t('saved')); onClose(); }
  };
  const hasPayments = fc && state.payments.some((p) => (p.cat || 'tuition') === fc.id);
  return (
    <Modal open onClose={onClose} title={creating ? t('add_fee') : t('edit_fee')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <div className="grid sm:grid-cols-2 gap-3"><NameFields f={f} set={set} errs={errs} t={t} /></div>
        <Field label={t('fee_kind')}>
          <div className={hasPayments ? 'pointer-events-none opacity-60' : ''}><Seg val={f.kind} on={(v) => set('kind', v)} opts={[['monthly', t('kind_monthly')], ['once', t('kind_once')]]} /></div>
        </Field>
        {f.kind === 'monthly' && (
          <Field label={t('starts_from')}>
            <select className="fld" value={f.from} onChange={(e) => set('from', e.target.value)}>
              {FEE_MONTHS.map((m) => <option key={m} value={m}>{fmt.m(m)}</option>)}
            </select>
          </Field>
        )}
        <div>
          <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('amount_per_class')}</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {classes.map((c) => (
              <label key={c.id} className="block">
                <span className="block text-xs text-slate-500 mb-1">{t('cls' + c.id)}</span>
                <span className="relative block">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">₹</span>
                  <input inputMode="numeric" className="fld pl-7" value={f.amounts[c.id] ?? ''} placeholder="0" onChange={(e) => set('amounts', { ...f.amounts, [c.id]: e.target.value.replace(/\D/g, '') })} />
                </span>
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">{t('amount_help')}</p>
        </div>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

function FeeCategories() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [edit, setEdit] = useState(undefined);
  const [armed, tap] = useArm();
  const all = state.settings.fee_categories || [];
  const used = (id) => state.payments.some((p) => (p.cat || 'tuition') === id);
  const remove = (fc) => tap(fc.id, async () => {
    const next = used(fc.id) ? all.map((x) => (x.id === fc.id ? { ...x, active: false } : x)) : all.filter((x) => x.id !== fc.id);
    if (await dispatch({ type: 'SETTING_SAVE', key: 'fee_categories', value: next })) toast(used(fc.id) ? t('archived') : t('removed'));
  });
  const restore = async (fc) => { if (await dispatch({ type: 'SETTING_SAVE', key: 'fee_categories', value: all.map((x) => (x.id === fc.id ? { ...x, active: true } : x)) })) toast(t('saved')); };
  return (
    <Card c="p-5">
      <H right={<Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_fee')}</Btn>}>{t('fee_cats')}</H>
      <ul className="divide-y divide-slate-100">
        {all.map((fc) => (
          <Row key={fc.id} title={tx(fc.name)} armed={armed === fc.id}
            sub={classList().filter((c) => fc.amounts?.[c.id]).map((c) => `${t('cls' + c.id)} ${money(fc.amounts[c.id])}`).join(' · ') || '—'}
            badges={fc.active === false
              ? <button onClick={() => restore(fc)} className="text-xs font-semibold text-navy-600 px-2 min-h-[36px]">{t('archived')} · {t('restore')}</button>
              : <Badge k={fc.kind === 'monthly' ? 'blue' : 'yellow'}>{fc.kind === 'monthly' ? t('kind_monthly') : t('kind_once')}</Badge>}
            onEdit={() => setEdit(fc)} delLabel={t('del')} onDelete={fc.active === false ? null : () => remove(fc)} />
        ))}
      </ul>
      {!all.length && <Empty />}
      {edit !== undefined && <FeeForm fc={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

export function Settings() {
  const { t } = useApp();
  return (
    <div className="space-y-5">
      <p className="text-slate-500 -mt-3">{t('settings_intro')}</p>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <div className="space-y-5"><AdmissionYear /><Classes /></div>
        <div className="space-y-5"><Subjects /><FeeCategories /></div>
      </div>
    </div>
  );
}
