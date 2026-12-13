// Add / edit any account right in the app (Teachers page and Users & logins page):
// full name, phone, login ID, password, role, assigned classes & subjects (teachers),
// linked students (parents & students). Works offline too: the change is saved on this device and
// sent to Supabase as soon as the internet is back.
import { useMemo, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Btn, Field, Modal, WaBtn } from './ui.jsx';
import { useApp } from '../context.js';
import { classList, subjects } from '../lib/school.js';
import { MIN_PW, ROLES, UsersService, generatePassword, loginLabel } from '../services/usersService.js';

export const needsStudents = (r) => r === 'parent' || r === 'student';

// toggle chips for classes / subjects ("All" = no limit)
export function Chips({ all, value, onChange, label, allLabel }) {
  const set = new Set(value);
  const flip = (id) => { const n = new Set(set); n.has(id) ? n.delete(id) : n.add(id); onChange(all.map((x) => x[0]).filter((x) => n.has(x))); };
  return (
    <div>
      <div className="text-sm font-semibold text-slate-700 mb-1.5">{label}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        <button type="button" onClick={() => onChange([])} aria-pressed={!value.length}
          className={'rounded-full px-3 min-h-[36px] text-sm font-semibold ring-1 ring-inset ' + (!value.length ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-slate-600 ring-slate-200')}>{allLabel}</button>
        {all.map(([id, lb]) => (
          <button type="button" key={id} onClick={() => flip(id)} aria-pressed={set.has(id)}
            className={'rounded-full px-3 min-h-[36px] text-sm font-semibold ring-1 ring-inset inline-flex items-center gap-1 ' + (set.has(id) ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
            {set.has(id) && <Icon n="check" s={13} />}{lb}
          </button>
        ))}
      </div>
    </div>
  );
}

export function StudentPicker({ value, onChange, single }) {
  const { state, t, tx } = useApp();
  const [q, setQ] = useState('');
  const list = useMemo(() => state.students
    .filter((s) => !q || tx(s.name).toLowerCase().includes(q.toLowerCase()) || String(s.roll) === q.trim())
    .sort((a, b) => a.cls.localeCompare(b.cls) || a.roll - b.roll), [state.students, q, tx]);
  const toggle = (id) => {
    if (single) return onChange([id]);
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  };
  return (
    <div className="rounded-xl ring-1 ring-slate-200">
      <div className="p-2 border-b border-slate-100"><input className="fld !min-h-[40px]" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} /></div>
      <ul className="max-h-56 overflow-y-auto p-1">
        {list.map((s) => {
          const on = value.includes(s.id);
          return (
            <li key={s.id}>
              <button type="button" onClick={() => toggle(s.id)} className={'w-full flex items-center gap-3 px-2.5 min-h-[44px] rounded-lg text-left text-sm ' + (on ? 'bg-navy-50' : 'hover:bg-slate-50')}>
                <span className={'w-5 h-5 grid place-items-center border-2 ' + (single ? 'rounded-full ' : 'rounded-md ') + (on ? 'bg-navy-700 border-navy-700 text-white' : 'border-slate-300')}>{on && <Icon n="check" s={12} />}</span>
                <span className="flex-1 min-w-0 truncate font-medium">{tx(s.name)}</span>
                <span className="text-xs text-slate-500 whitespace-nowrap">{t('cls' + s.cls)} · {s.roll}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* user = null → new account; fixedRole = 'teacher' on the Teachers page; passwordOnly = quick password reset */
export function AccountForm({ user, fixedRole, passwordOnly, onClose, onSaved }) {
  const { D, t, tx, toast } = useApp();
  const creating = !user;
  const self = !!user && user.id === UsersService.selfId;
  const [f, setF] = useState(() => ({
    full_name: user?.full_name || '', phone: user?.phone || '', login: loginLabel(user?.email || ''),
    role: user?.role || fixedRole || 'teacher', password: creating || passwordOnly ? generatePassword() : '',
    assigned_classes: user?.assigned_classes || [], assigned_subjects: user?.assigned_subjects || [], student_ids: user?.student_ids || [],
  }));
  const [err, setErr] = useState({});
  const [fail, setFail] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setErr((e) => ({ ...e, [k]: undefined })); setFail(''); };
  const classes = classList().map((c) => [c.id, tx(c.name)]);
  const subs = subjects().map((s) => [s, t('sub_' + s)]);

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (creating && !f.full_name.trim()) er.full_name = t('required');
    if (!f.login.trim() && (creating || user?.email)) er.login = t('required');
    if ((creating || passwordOnly) && f.password.length < MIN_PW) er.password = t('ue_short_password');
    if (needsStudents(f.role) && !f.student_ids.length) er.student_ids = t('pick_child');
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const ids = f.role === 'student' ? f.student_ids.slice(0, 1) : f.student_ids;
    try {
      const r = await UsersService.save({ id: user?.id, login: f.login, role: f.role, full_name: f.full_name, phone: f.phone, student_ids: ids, assigned_classes: f.assigned_classes, assigned_subjects: f.assigned_subjects }, f.password || null, t);
      toast(r.queued ? t('saved_offline') : creating ? t('created') : f.password ? t('pw_changed') : t('saved'));
      const phone = f.phone.trim() || (ids.length ? D.byId[ids[0]]?.phone : '');
      onSaved(f.password ? { email: f.login.trim(), password: f.password, phone } : null, r);
    } catch (x) { setFail(x.message); }
    setBusy(false);
  };

  const title = passwordOnly ? `${t('reset_pw')} — ${user.full_name || loginLabel(user.email)}`
    : fixedRole === 'teacher' ? (creating ? t('add_teacher') : t('edit_teacher')) : creating ? t('add_user') : t('edit_user');
  const pwField = (
    <Field label={creating || passwordOnly ? t('password') + ' *' : t('new_password_opt')} err={err.password}>
      <div className="flex gap-2">
        <input className="fld font-mono" value={f.password} onChange={(e) => set('password', e.target.value)} placeholder={creating || passwordOnly ? '' : t('keep_password')} autoComplete="new-password" aria-label={t('password')} />
        <button type="button" onClick={() => set('password', generatePassword())} aria-label={t('generate')} title={t('generate')} className="shrink-0 w-11 rounded-xl ring-1 ring-slate-200 grid place-items-center text-navy-700 hover:bg-slate-50"><Icon n="refresh" s={16} /></button>
      </div>
    </Field>
  );
  return (
    <Modal open wide={!passwordOnly} onClose={onClose} title={title}>
      <form onSubmit={submit} className="space-y-3.5" noValidate>
        {fail && <div className="rounded-xl bg-rose-50 text-rose-800 p-3 text-sm">{fail}</div>}
        {passwordOnly ? pwField : (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label={t('full_name') + (creating ? ' *' : '')} err={err.full_name}><input className="fld" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} autoComplete="off" aria-label={t('full_name')} /></Field>
              <Field label={t('phone')} err={err.phone}><input className="fld" type="tel" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+91 98470 12345" aria-label={t('phone')} /></Field>
              <Field label={t('login_id') + (creating || user?.email ? ' *' : '')} err={err.login}>
                <input className="fld" value={f.login} onChange={(e) => set('login', e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={creating || user?.email ? t('login_id_ph') : t('login_unchanged')} aria-label={t('login_id')} />
              </Field>
              {pwField}
            </div>
            <p className="text-xs text-slate-500 -mt-1">{t('login_id_help')}</p>
            {!fixedRole && (
              <Field label={t('acct_role')}>
                <select className="fld" value={f.role} disabled={self} onChange={(e) => set('role', e.target.value)} aria-label={t('acct_role')}>
                  {ROLES.map((r) => <option key={r} value={r}>{t('role_' + r)}</option>)}
                </select>
                {self && <span className="block text-xs text-slate-500 mt-1">{t('own_role')}</span>}
              </Field>
            )}
            {!fixedRole && <div className="text-sm text-slate-600 rounded-xl bg-slate-50 p-3">{t('role_help_' + f.role)}</div>}
            {f.role === 'teacher' && (
              <>
                <Chips label={t('assigned_classes')} allLabel={t('all_classes')} all={classes} value={f.assigned_classes} onChange={(v) => set('assigned_classes', v)} />
                <Chips label={t('subjects_t')} allLabel={t('all_subjects')} all={subs} value={f.assigned_subjects} onChange={(v) => set('assigned_subjects', v)} />
                <p className="text-xs text-slate-500">{t('teacher_scope_help')}</p>
              </>
            )}
            {needsStudents(f.role) && (
              <Field label={(f.role === 'student' ? t('linked_one') : t('linked')) + ' *'} err={err.student_ids}>
                <StudentPicker value={f.student_ids} single={f.role === 'student'} onChange={(v) => set('student_ids', v)} />
              </Field>
            )}
          </>
        )}
        <div className="flex justify-end gap-2">
          <Btn kind="ghost" on={onClose}>{t('cancel')}</Btn>
          <Btn type="submit" disabled={busy}><Icon n="check" s={16} />{busy ? t('saving') : passwordOnly ? t('reset_pw') : t('save')}</Btn>
        </div>
      </form>
    </Modal>
  );
}

export function CredentialsModal({ creds, onClose }) {
  const { t, lang, toast } = useApp();
  const site = window.location.origin;
  const id = loginLabel(creds.email);
  const text = lang === 'ml'
    ? `അസ്സലാമു അലൈക്കും. മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി ആപ്പിലേക്കുള്ള ലോഗിൻ:\n${site}\nലോഗിൻ ഐഡി: ${id}\nപാസ്‌വേഡ്: ${creds.password}\nആദ്യ ലോഗിനു ശേഷം പാസ്‌വേഡ് മാറ്റുക.`
    : `Assalamu alaikum. Your login for the Manarul Huda IFORD Brainery app:\n${site}\nLogin ID: ${id}\nPassword: ${creds.password}\nPlease change the password after your first sign-in.`;
  const copy = () => { try { navigator.clipboard.writeText(text).then(() => toast(t('copied')), () => {}); } catch (e) { /* ignore */ } };
  return (
    <Modal open onClose={onClose} title={t('share_login')}>
      <div className="rounded-2xl bg-navy-50 p-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3"><span className="text-slate-500">{t('login_id')}</span><span className="font-semibold break-all text-right">{id}</span></div>
        <div className="flex justify-between gap-3"><span className="text-slate-500">{t('password')}</span><span className="font-mono font-bold text-navy-900">{creds.password}</span></div>
      </div>
      <p className="text-xs text-slate-500 mt-3">{t('creds_note')}</p>
      <div className="flex gap-2 mt-4 flex-wrap">
        <Btn kind="ghost" on={copy}><Icon n="copy" s={16} />{t('copy')}</Btn>
        <WaBtn phone={creds.phone || ''} label="WhatsApp" text={text} />
      </div>
    </Modal>
  );
}
