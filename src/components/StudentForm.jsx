import { admissionYear, classIds } from '../lib/school.js';
// Add / edit a student (admin & teachers). Aadhaar and medical notes are saved separately
// (table `student_private`, staff-only); everyone else only ever sees the last 4 Aadhaar digits.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Avatar, Btn, Field, Modal } from './ui.jsx';
import { makeStudentPhoto } from '../lib/photos.js';
import { useApp } from '../context.js';
import { BLOOD_GROUPS } from '../data/constants.js';
import { TODAY, uid } from '../lib/utils.js';
import { formatAadhaar, validAadhaar } from '../lib/students.js';

// Bilingual sample values ({en, ml}) stay bilingual unless the field is actually changed.
const txv = (v, lang) => (v == null ? '' : typeof v === 'object' ? v[lang] || v.en || v.ml || '' : String(v));
const keep = (orig, typed, lang) => (typed.trim() === txv(orig, lang).trim() ? orig ?? null : typed.trim() || null);
const digits = (v) => String(v || '').replace(/\D/g, '');
const phoneFmt = (v) => { const d = digits(v).replace(/^91(?=\d{10}$)/, ''); return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : String(v || '').trim(); };
const phoneOk = (v) => { const d = digits(v).replace(/^91(?=\d{10}$)/, ''); return d.length === 10; };

// Defined at module level so inputs keep focus while typing.
const Section = ({ icon, title, children }) => (
  <section className="space-y-3">
    <h4 className="flex items-center gap-2 font-bold text-navy-800 pt-2"><Icon n={icon} s={17} />{title}</h4>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
  </section>
);

export function StudentForm({ student, onClose, onSaved }) {
  const { state, dispatch, t, lang, toast } = useApp();
  const creating = !student;
  const s = student || {};
  const nextRoll = (c) => Math.max(0, ...state.students.filter((x) => x.cls === c).map((x) => x.roll)) + 1;
  const priv = (state.private || {})[s.id] || { aadhaar: '', medical: '' };
  const name = typeof s.name === 'object' ? s.name : { en: s.name || '', ml: '' };

  const [f, setF] = useState({
    adm_no: s.adm_no || '', cls: s.cls || classIds()[0], roll: String(s.roll || nextRoll(s.cls || classIds()[0])),
    name_en: name.en || '', name_ml: name.ml || '', photo: s.photo || null,
    dob: s.dob || '', blood: s.blood && s.blood !== '—' ? s.blood : '', aadhaar: formatAadhaar(priv.aadhaar),
    father: txv(s.father, lang), mother: txv(s.mother, lang), guardian: txv(s.guardian, lang), occupation: txv(s.occupation, lang),
    phone: s.phone || '', whatsapp: s.whatsapp || '', sameWa: !s.whatsapp || s.whatsapp === s.phone,
    em_name: txv(s.emergency?.name, lang), em_phone: s.emergency?.phone || '',
    house: s.addr?.house || '', place: s.addr?.place || '', post: s.addr?.post || '', district: s.addr?.district || 'Malappuram', pin: s.addr?.pin || '',
    prev_school: s.prev_school || '', medical: priv.medical || '',
  });
  const [rollTouched, setRollTouched] = useState(!creating);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };

  // any picture → centre-cropped 200 × 200 JPEG (~20 KB), saved with the student (no storage bucket)
  const [photoBusy, setPhotoBusy] = useState(false);
  const onPhoto = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try { set('photo', await makeStudentPhoto(file)); } catch (x) { toast(t('photo_bad')); }
    setPhotoBusy(false);
  };

  const validate = () => {
    const er = {};
    const req = t('required');
    if (!f.adm_no.trim()) er.adm_no = req;
    else if (state.students.some((x) => x.id !== s.id && (x.adm_no || '').toLowerCase() === f.adm_no.trim().toLowerCase())) er.adm_no = t('adm_dup');
    if (!/^\d{1,3}$/.test(f.roll) || +f.roll < 1) er.roll = req;
    else if (state.students.some((x) => x.id !== s.id && x.cls === f.cls && x.roll === +f.roll)) er.roll = t('roll_dup');
    if (!f.name_en.trim() && !f.name_ml.trim()) er.name_en = req;
    if (!phoneOk(f.phone)) er.phone = t('phone_invalid');
    if (!f.sameWa && f.whatsapp && !phoneOk(f.whatsapp)) er.whatsapp = t('phone_invalid');
    if (f.em_phone && !phoneOk(f.em_phone)) er.em_phone = t('phone_invalid');
    if (f.pin && !/^\d{6}$/.test(f.pin)) er.pin = t('pin_invalid');
    if (f.aadhaar && !validAadhaar(f.aadhaar)) er.aadhaar = t('aadhaar_invalid');
    if (f.dob && f.dob > TODAY) er.dob = req;
    return er;
  };

  const save = async (e) => {
    e.preventDefault();
    const er = validate();
    setErrs(er);
    if (Object.keys(er).length) { document.querySelector('[data-err="1"]')?.scrollIntoView({ block: 'center' }); return; }
    const en = f.name_en.trim() || f.name_ml.trim();
    const ml = f.name_ml.trim() || en;
    const rec = {
      ...s,
      id: s.id || 's' + uid() + uid(),
      adm_no: f.adm_no.trim(), cls: f.cls, roll: +f.roll,
      name: { en, ml }, photo: f.photo, dob: f.dob || null, blood: f.blood || '—',
      father: keep(s.father, f.father, lang), mother: keep(s.mother, f.mother, lang), guardian: keep(s.guardian, f.guardian, lang),
      occupation: keep(s.occupation, f.occupation, lang),
      phone: phoneFmt(f.phone), whatsapp: f.sameWa ? phoneFmt(f.phone) : phoneFmt(f.whatsapp) || null,
      emergency: { name: keep(s.emergency?.name, f.em_name, lang) || '', phone: phoneFmt(f.em_phone) },
      addr: { house: f.house.trim(), place: f.place.trim(), post: f.post.trim(), district: f.district.trim(), pin: f.pin.trim() },
      prev_school: f.prev_school.trim() || null,
      history: s.history || [{ year: '2026–27', cls: f.cls, note: { en: 'Joined IFORD Brainery', ml: 'ഐഫോഡ് ബ്രൈനറിയിൽ ചേർന്നു' } }],
    };
    setBusy(true);
    const done = await dispatch({ type: 'STUDENT_SAVE', s: rec, priv: { aadhaar: digits(f.aadhaar), medical: f.medical.trim() } });
    setBusy(false);
    if (!done) return;
    toast(t('saved'));
    onSaved && onSaved(rec.id);
  };

  const F = ({ k, label, req, type = 'text', ...rest }) => (
    <div data-err={errs[k] ? '1' : undefined}>
      <Field label={label + (req ? ' *' : '')} err={errs[k]}>
        <input type={type} className="fld" value={f[k]} onChange={(e) => set(k, e.target.value)} {...rest} />
      </Field>
    </div>
  );

  return (
    <Modal open wide onClose={onClose} title={creating ? t('add_student') : t('edit_student')}>
      <form onSubmit={save} noValidate className="space-y-5">
        <Section icon="users" title={t('personal')}>
          <div className="sm:col-span-2 flex items-center gap-4">
            <Avatar name={f.name_en || f.name_ml || '?'} photo={f.photo} size={72} />
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-xl ring-1 ring-slate-200 px-4 min-h-[44px] text-sm font-semibold text-navy-700 cursor-pointer hover:bg-slate-50">
                <Icon n="camera" s={16} />{photoBusy ? t('photo_working') : f.photo ? t('change_photo') : t('upload_photo')}
                <input type="file" accept="image/*" className="sr-only" onChange={onPhoto} aria-label={f.photo ? t('change_photo') : t('upload_photo')} />
              </label>
              {f.photo && <button type="button" onClick={() => set('photo', null)} className="inline-flex items-center gap-1.5 rounded-xl px-3 min-h-[44px] text-sm font-semibold text-rose-600 hover:bg-rose-50"><Icon n="trash" s={15} />{t('remove_photo')}</button>}
              <span className="basis-full text-xs text-slate-500">{t('photo_hint')}</span>
            </div>
          </div>
          {F({ k: 'adm_no', label: t('adm_no'), req: true, placeholder: `MH/${admissionYear()}/001` })}
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('cls') + ' *'}>
              <select className="fld" value={f.cls} onChange={(e) => { const c = e.target.value; setF((o) => ({ ...o, cls: c, roll: rollTouched ? o.roll : String(nextRoll(c)) })); }}>
                {classIds().map((c) => <option key={c} value={c}>{t("cls" + c)}</option>)}
              </select>
            </Field>
            <div data-err={errs.roll ? '1' : undefined}>
              <Field label={t('roll') + ' *'} err={errs.roll}>
                <input inputMode="numeric" className="fld" value={f.roll} onChange={(e) => { setRollTouched(true); set('roll', digits(e.target.value).slice(0, 3)); }} />
              </Field>
            </div>
          </div>
          {F({ k: 'name_en', label: t('full_name') + ' (English)', req: true, autoComplete: 'off' })}
          {F({ k: 'name_ml', label: t('full_name') + ' (മലയാളം)', autoComplete: 'off' })}
          {F({ k: 'dob', label: t('dob'), type: 'date', max: TODAY })}
          <Field label={t('blood')}>
            <select className="fld" value={f.blood} onChange={(e) => set('blood', e.target.value)}>
              <option value="">—</option>
              {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2" data-err={errs.aadhaar ? '1' : undefined}>
            <Field label={t('aadhaar')} err={errs.aadhaar}>
              <input inputMode="numeric" autoComplete="off" className="fld font-mono tracking-wider" placeholder="XXXX XXXX XXXX" value={f.aadhaar} onChange={(e) => set('aadhaar', formatAadhaar(e.target.value))} />
            </Field>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5"><Icon n="shield" s={13} />{t('aadhaar_note')}</p>
          </div>
        </Section>

        <Section icon="users" title={t('guardians')}>
          {F({ k: 'father', label: t('father') })}
          {F({ k: 'mother', label: t('mother') })}
          {F({ k: 'guardian', label: t('guardian') })}
          {F({ k: 'occupation', label: t('occupation') })}
          {F({ k: 'phone', label: t('parent_phone'), req: true, type: 'tel', inputMode: 'tel', placeholder: '+91 ' })}
          <div>
            {f.sameWa ? (
              <Field label={t('wa_no')}><div className="fld flex items-center text-slate-500">{f.phone || '—'}</div></Field>
            ) : F({ k: 'whatsapp', label: t('wa_no'), type: 'tel', inputMode: 'tel', placeholder: '+91 ' })}
            <label className="mt-1.5 flex items-center gap-2 text-sm text-slate-600 min-h-[32px]">
              <input type="checkbox" className="w-4 h-4 accent-navy-700" checked={f.sameWa} onChange={(e) => set('sameWa', e.target.checked)} />{t('same_as_phone')}
            </label>
          </div>
          {F({ k: 'em_name', label: t('emergency') + ' — ' + t('name') })}
          {F({ k: 'em_phone', label: t('emergency') + ' — ' + t('phone'), type: 'tel', inputMode: 'tel', placeholder: '+91 ' })}
        </Section>

        <Section icon="home" title={t('address_other')}>
          {F({ k: 'house', label: t('house_name') })}
          {F({ k: 'place', label: t('place') })}
          {F({ k: 'post', label: t('post_office') })}
          {F({ k: 'district', label: t('district') })}
          {F({ k: 'pin', label: t('pincode'), inputMode: 'numeric', maxLength: 6 })}
          {F({ k: 'prev_school', label: t('prev_school_madrasa') })}
          <div className="sm:col-span-2">
            <Field label={t('medical')}>
              <textarea rows="3" className="fld" value={f.medical} onChange={(e) => set('medical', e.target.value)} placeholder={t('medical_ph')} />
            </Field>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5"><Icon n="shield" s={13} />{t('staff_only_note')}</p>
          </div>
        </Section>

        <div className="flex gap-2 justify-end sticky bottom-0 bg-white pt-3 pb-1 border-t border-slate-100">
          <Btn kind="ghost" on={onClose}>{t('cancel')}</Btn>
          <Btn type="submit" disabled={busy}><Icon n="check" s={16} />{t('save')}</Btn>
        </div>
      </form>
    </Modal>
  );
}
