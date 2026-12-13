import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty, Field, Modal, Seg, WaBtn } from '../../components/ui.jsx';
import { useConfirm } from '../../components/ConfirmDelete.jsx';
import { useApp } from '../../context.js';
import { ROLES, UsersService, generatePassword, validEmail } from '../../services/usersService.js';

const ROLE_COLOR = { admin: 'blue', teacher: 'green', parent: 'yellow', student: 'gray' };
const needsStudents = (r) => r === 'parent' || r === 'student';

// Admin-only: who can sign in, their role, and which students a parent/student account can see.
export function Users() {
  const { t, toast } = useApp();
  const [users, setUsers] = useState(null);
  const [err, setErr] = useState('');
  const [fl, setFl] = useState('all');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // {mode:'create'|'edit', user}
  const [pw, setPw] = useState(null); // user whose password is being reset
  const [creds, setCreds] = useState(null); // {email, password, phone?} to share after create/reset

  const load = async () => {
    setErr('');
    try { setUsers(await UsersService.list()); } catch (e) { setErr(e.message); setUsers([]); }
  };
  useEffect(() => { load(); }, []);

  const [ask, confirmDialog] = useConfirm();
  const remove = (u) => ask(`${t('del_account_q')} “${u.full_name || u.email}”?`, async () => {
    try { await UsersService.remove(u.id); toast(t('removed')); load(); return true; } catch (e) { toast(e.message); return false; }
  }, { title: t('del_account'), note: t('del_account_note') });

  if (!users) return <Card c="p-6 text-center text-slate-500">{t('loading')}</Card>;
  const count = (r) => users.filter((u) => u.role === r).length;
  const list = users.filter((u) => (fl === 'all' || u.role === fl)
    && (!q || `${u.full_name || ''} ${u.email || ''}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="space-y-4">
      <p className="text-slate-500 -mt-3">{t('users_intro')}{UsersService.mode === 'local' && <span className="block text-xs mt-1">{t('demo_users')}</span>}</p>
      {err && <Card c="p-4 text-sm text-rose-700 !border-rose-200 bg-rose-50">{err}</Card>}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {ROLES.map((r) => (
          <button key={r} onClick={() => setFl(fl === r ? 'all' : r)} className={'text-left bg-white rounded-2xl border p-4 transition ' + (fl === r ? 'border-navy-500 ring-2 ring-navy-100' : 'border-slate-200/80 hover:border-navy-300')}>
            <div className="text-3xl font-extrabold text-navy-900">{count(r)}</div>
            <div className="mt-1"><Badge k={ROLE_COLOR[r]}>{t('role_' + r)}</Badge></div>
          </button>
        ))}
      </div>

      <Card c="overflow-hidden">
        <div className="p-4 flex flex-col md:flex-row gap-3 md:items-center border-b border-slate-100">
          <Seg val={fl} on={setFl} opts={[['all', t('all')], ...ROLES.map((r) => [r, t('role_' + r)])]} />
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" /></span>
            <input className="fld pl-10" placeholder={t('search_user')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Btn on={() => setForm({ mode: 'create', user: { email: '', full_name: '', role: 'parent', student_ids: [] } })}><Icon n="plus" s={16} />{t('add_user')}</Btn>
        </div>
        <ul className="divide-y divide-slate-100">
          {list.map((u) => (
            <UserRow key={u.id} u={u} self={u.id === UsersService.selfId}
              onEdit={() => setForm({ mode: 'edit', user: u })} onPw={() => setPw(u)} onRemove={() => remove(u)} />
          ))}
        </ul>
        {!list.length && <Empty />}
      </Card>

      {form && (
        <UserForm form={form} onClose={() => setForm(null)} existing={users}
          onSaved={(c) => { setForm(null); load(); if (c) setCreds(c); }} />
      )}
      {pw && <PasswordModal user={pw} onClose={() => setPw(null)} onDone={(c) => { setPw(null); setCreds(c); }} />}
      {creds && <CredentialsModal creds={creds} onClose={() => setCreds(null)} />}
      {confirmDialog}
    </div>
  );
}

function UserRow({ u, self, onEdit, onPw, onRemove }) {
  const { D, t, tx } = useApp();
  const kids = (u.student_ids || []).map((id) => D.byId[id]).filter(Boolean);
  return (
    <li className="p-4 grid gap-3 md:grid-cols-[1.3fr_1fr_auto] md:items-center">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={u.full_name || u.email || '?'} size={42} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{u.full_name || '—'} {self && <span className="text-xs text-slate-500 font-medium">{t('you_tag')}</span>}</div>
          <div className="text-xs text-slate-500 truncate">{u.email || '—'}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <Badge k={ROLE_COLOR[u.role]}>{t('role_' + u.role)}</Badge>
        {kids.map((s) => <Badge key={s.id}>{tx(s.name)} · {s.cls}</Badge>)}
        {needsStudents(u.role) && !kids.length && <Badge k="red">{t('no_link')}</Badge>}
      </div>
      <div className="flex gap-1 md:justify-end">
        <button onClick={onEdit} aria-label={t('edit')} title={t('edit')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={17} /></button>
        <button onClick={onPw} aria-label={t('reset_pw')} title={t('reset_pw')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 hover:text-navy-700 hover:bg-slate-100"><Icon n="key" s={17} /></button>
        {!self && (
          <button onClick={onRemove} title={t('del')} aria-label={`${t('del')} — ${u.full_name || u.email}`} className="h-10 w-10 rounded-xl grid place-items-center transition text-slate-500 hover:text-rose-600 hover:bg-rose-50">
            <Icon n="trash" s={17} />
          </button>
        )}
      </div>
    </li>
  );
}

function StudentPicker({ value, onChange, single }) {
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
      <div className="p-2 border-b border-slate-100"><input className="fld !min-h-[40px]" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ul className="max-h-56 overflow-y-auto p-1">
        {list.map((s) => {
          const on = value.includes(s.id);
          return (
            <li key={s.id}>
              <button type="button" onClick={() => toggle(s.id)} className={'w-full flex items-center gap-3 px-2.5 min-h-[44px] rounded-lg text-left text-sm ' + (on ? 'bg-navy-50' : 'hover:bg-slate-50')}>
                <span className={'w-5 h-5 grid place-items-center border-2 ' + (single ? 'rounded-full ' : 'rounded-md ') + (on ? 'bg-navy-700 border-navy-700 text-white' : 'border-slate-300')}>{on && <Icon n="check" s={12} />}</span>
                <span className="flex-1 min-w-0 truncate font-medium">{tx(s.name)}</span>
                <span className="text-xs text-slate-500 whitespace-nowrap">{t("cls" + s.cls)} · {s.roll}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function UserForm({ form, onClose, onSaved, existing }) {
  const { t, toast, D } = useApp();
  const creating = form.mode === 'create';
  const self = form.user.id && form.user.id === UsersService.selfId;
  const [f, setF] = useState({ ...form.user, student_ids: form.user.student_ids || [], password: creating ? generatePassword() : '' });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => {
    setF((o) => ({ ...o, [k]: v }));
    setErrs((e) => ({ ...e, [k === 'student_ids' ? 'students' : k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (creating) {
      if (!validEmail(f.email)) er.email = t('email_invalid');
      else if (existing.some((u) => (u.email || '').toLowerCase() === f.email.trim().toLowerCase())) er.email = t('email_taken');
      if (f.password.length < 8) er.password = t('pw_short');
    }
    if (needsStudents(f.role) && !f.student_ids.length) er.students = t('pick_child');
    setErrs(er);
    if (Object.keys(er).length) return;
    const ids = needsStudents(f.role) ? (f.role === 'student' ? f.student_ids.slice(0, 1) : f.student_ids) : [];
    setBusy(true);
    try {
      if (creating) {
        await UsersService.create({ email: f.email, password: f.password, role: f.role, full_name: f.full_name.trim(), student_ids: ids });
        const phone = ids.length ? D.byId[ids[0]]?.phone : '';
        toast(t('created'));
        onSaved({ email: f.email.trim(), password: f.password, phone });
      } else {
        await UsersService.update(f.id, { role: f.role, full_name: f.full_name.trim() || null, student_ids: ids });
        toast(t('saved'));
        onSaved(null);
      }
    } catch (e2) { setErrs({ server: e2.message }); }
    setBusy(false);
  };

  return (
    <Modal open onClose={onClose} title={creating ? t('add_user') : t('edit_user')} wide>
      <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4" noValidate>
        {errs.server && <div className="sm:col-span-2 rounded-xl bg-rose-50 text-rose-800 p-3 text-sm">{errs.server}</div>}
        <Field label={t('full_name')}><input className="fld" value={f.full_name || ''} onChange={(e) => set('full_name', e.target.value)} /></Field>
        <Field label={t('email') + (creating ? ' *' : '')} err={errs.email}>
          <input type="email" className="fld disabled:bg-slate-50 disabled:text-slate-500" value={f.email || ''} disabled={!creating} onChange={(e) => set('email', e.target.value)} autoComplete="off" />
        </Field>
        {creating && (
          <Field label={t('temp_pw') + ' *'} err={errs.password}>
            <div className="flex gap-2">
              <input className="fld font-mono" value={f.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" />
              <button type="button" onClick={() => set('password', generatePassword())} title={t('generate')} aria-label={t('generate')} className="shrink-0 w-11 rounded-xl ring-1 ring-slate-200 grid place-items-center text-navy-700 hover:bg-slate-50"><Icon n="refresh" s={16} /></button>
            </div>
          </Field>
        )}
        <Field label={t('acct_role')}>
          <select className="fld" value={f.role} disabled={self} onChange={(e) => set('role', e.target.value)}>
            {ROLES.map((r) => <option key={r} value={r}>{t('role_' + r)}</option>)}
          </select>
          {self && <span className="block text-xs text-slate-500 mt-1">{t('own_role')}</span>}
        </Field>
        <div className="sm:col-span-2 text-sm text-slate-600 rounded-xl bg-slate-50 p-3">{t('role_help_' + f.role)}</div>
        {needsStudents(f.role) && (
          <div className="sm:col-span-2">
            <Field label={(f.role === 'student' ? t('linked_one') : t('linked')) + ' *'} err={errs.students}>
              <StudentPicker value={f.student_ids} single={f.role === 'student'} onChange={(v) => set('student_ids', v)} />
            </Field>
          </div>
        )}
        <div className="sm:col-span-2 flex gap-2 justify-end">
          <Btn kind="ghost" on={onClose}>{t('cancel')}</Btn>
          <Btn type="submit" disabled={busy}><Icon n="check" s={16} />{creating ? t('add_user') : t('save')}</Btn>
        </div>
      </form>
    </Modal>
  );
}

function PasswordModal({ user, onClose, onDone }) {
  const { t, toast, D } = useApp();
  const [p, setP] = useState(generatePassword());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (p.length < 8) { setErr(t('pw_short')); return; }
    setBusy(true);
    try {
      await UsersService.setPassword(user.id, p);
      toast(t('pw_changed'));
      onDone({ email: user.email, password: p, phone: (user.student_ids || []).length ? D.byId[user.student_ids[0]]?.phone : '' });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={t('reset_pw') + ' — ' + (user.full_name || user.email)}>
      <Field label={t('new_pw')} err={err}>
        <div className="flex gap-2">
          <input className="fld font-mono" value={p} onChange={(e) => setP(e.target.value)} />
          <button type="button" onClick={() => setP(generatePassword())} aria-label={t('generate')} className="shrink-0 w-11 rounded-xl ring-1 ring-slate-200 grid place-items-center text-navy-700 hover:bg-slate-50"><Icon n="refresh" s={16} /></button>
        </div>
      </Field>
      <div className="flex gap-2 justify-end mt-5"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn on={go} disabled={busy}>{t('reset_pw')}</Btn></div>
    </Modal>
  );
}

export function CredentialsModal({ creds, onClose }) {
  const { t, lang, toast } = useApp();
  const site = window.location.origin;
  const text = lang === 'ml'
    ? `അസ്സലാമു അലൈക്കും. മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി ആപ്പിലേക്കുള്ള ലോഗിൻ:\n${site}\nഇമെയിൽ: ${creds.email}\nപാസ്‌വേഡ്: ${creds.password}\nആദ്യ ലോഗിനു ശേഷം പാസ്‌വേഡ് മാറ്റുക.`
    : `Assalamu alaikum. Your login for the Manarul Huda IFORD Brainery app:\n${site}\nEmail: ${creds.email}\nPassword: ${creds.password}\nPlease change the password after your first sign-in.`;
  const copy = () => { try { navigator.clipboard.writeText(text).then(() => toast(t('copied')), () => {}); } catch (e) { /* ignore */ } };
  return (
    <Modal open onClose={onClose} title={t('share_login')}>
      <div className="rounded-2xl bg-navy-50 p-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3"><span className="text-slate-500">{t('email')}</span><span className="font-semibold break-all text-right">{creds.email}</span></div>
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
