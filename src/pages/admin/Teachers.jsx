// Admin → Teachers: add / edit / remove teacher logins with phone, assigned classes and subjects.
// A teacher account is a normal login (profiles.role = 'teacher'), so they can sign in right away.
// Assigned classes/subjects limit what the teacher sees, and the database lets them save attendance
// and timetable only for their classes, and marks only for their classes & subjects (supabase/upgrade_009_roles_teachers.sql). Empty = all classes / all subjects.
import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty, Field, Modal } from '../../components/ui.jsx';
import { useConfirm } from '../../components/ConfirmDelete.jsx';
import { useApp } from '../../context.js';
import { classList, subjects } from '../../lib/school.js';
import { UsersService, generatePassword, validEmail } from '../../services/usersService.js';
import { CredentialsModal } from './Users.jsx';

const PHONE_RE = /^\+?[0-9 ()-]{6,20}$/;

// toggle chips for classes / subjects
function Chips({ all, value, onChange, label, allLabel }) {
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

function TeacherForm({ teacher, list, onClose, onSaved }) {
  const { t, tx } = useApp();
  const edit = !!teacher;
  const [f, setF] = useState({
    full_name: teacher?.full_name || '', phone: teacher?.phone || '', email: teacher?.email || '',
    password: edit ? '' : generatePassword(), assigned_classes: teacher?.assigned_classes || [], assigned_subjects: teacher?.assigned_subjects || [],
  });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const classes = classList().map((c) => [c.id, tx(c.name)]);
  const subs = subjects().map((s) => [s, t('sub_' + s)]);
  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.full_name.trim()) er.full_name = t('required');
    if (!validEmail(f.email)) er.email = t('email_invalid');
    else if (list.some((u) => u.id !== teacher?.id && (u.email || '').toLowerCase() === f.email.trim().toLowerCase())) er.email = t('email_taken');
    if (f.phone.trim() && !PHONE_RE.test(f.phone.trim())) er.phone = t('phone_invalid_any');
    if ((!edit || f.password) && f.password.length < 8) er.password = t('pw_short');
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    const data = { full_name: f.full_name.trim(), phone: f.phone.trim() || null, assigned_classes: f.assigned_classes, assigned_subjects: f.assigned_subjects };
    try {
      if (!edit) {
        await UsersService.create({ ...data, email: f.email.trim(), password: f.password, role: 'teacher', student_ids: [] });
        onSaved({ email: f.email.trim(), password: f.password, phone: f.phone.trim() });
      } else {
        await UsersService.update(teacher.id, data);
        if (f.email.trim().toLowerCase() !== (teacher.email || '').toLowerCase()) await UsersService.setEmail(teacher.id, f.email.trim());
        if (f.password) { await UsersService.setPassword(teacher.id, f.password); onSaved({ email: f.email.trim(), password: f.password, phone: f.phone.trim() }); } else onSaved(null);
      }
    } catch (x) { setFail(x.message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={edit ? t('edit_teacher') : t('add_teacher')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('full_name') + ' *'} err={err.full_name}><input className="fld" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} autoComplete="off" /></Field>
          <Field label={t('phone')} err={err.phone}><input className="fld" type="tel" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+91 98470 12345" /></Field>
        </div>
        <Field label={t('login_id_email') + ' *'} err={err.email}><input className="fld" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="off" /></Field>
        <Field label={edit ? t('new_password_opt') : t('password') + ' *'} err={err.password}>
          <div className="flex gap-2">
            <input className="fld font-mono" value={f.password} onChange={(e) => set('password', e.target.value)} placeholder={edit ? t('keep_password') : ''} autoComplete="new-password" />
            <button type="button" onClick={() => set('password', generatePassword())} aria-label={t('generate')} title={t('generate')} className="shrink-0 w-11 rounded-xl ring-1 ring-slate-200 grid place-items-center text-navy-700 hover:bg-slate-50"><Icon n="refresh" s={16} /></button>
          </div>
        </Field>
        <Chips label={t('assigned_classes')} allLabel={t('all_classes')} all={classes} value={f.assigned_classes} onChange={(v) => set('assigned_classes', v)} />
        <Chips label={t('subjects_t')} allLabel={t('all_subjects')} all={subs} value={f.assigned_subjects} onChange={(v) => set('assigned_subjects', v)} />
        <p className="text-xs text-slate-500">{t('teacher_scope_help')}</p>
        {fail && <p className="text-sm text-rose-600">{fail}</p>}
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit" disabled={busy}>{busy ? t('saving') : t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

export function Teachers() {
  const { t, tx, toast } = useApp();
  const [users, setUsers] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(undefined); // null = new, object = edit
  const [creds, setCreds] = useState(null);
  const load = async () => {
    setErr('');
    try { setUsers(await UsersService.list()); } catch (e) { setErr(e.message); setUsers([]); }
  };
  useEffect(() => { load(); }, []);
  const [ask, confirmDialog] = useConfirm();
  if (!users) return <Card c="p-6 text-center text-slate-500">{t('loading')}</Card>;
  const teachers = users.filter((u) => u.role === 'teacher')
    .filter((u) => !q || `${u.full_name || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
  const clsName = (id) => tx(classList().find((c) => c.id === id)?.name) || id;
  const remove = (u) => ask(`${t('del_account_q')} “${u.full_name || u.email}”?`, async () => {
    try { await UsersService.remove(u.id); toast(t('removed')); load(); return true; } catch (e) { toast(e.message); return false; }
  }, { title: t('del_account'), note: t('del_account_note') });
  return (
    <div className="space-y-4">
      <p className="text-slate-500 -mt-3">{t('teachers_intro')}{UsersService.mode === 'local' && <span className="block text-xs mt-1">{t('demo_users')}</span>}</p>
      {err && <Card c="p-4 text-sm text-rose-700 bg-rose-50">{err}</Card>}
      <Card c="p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" s={16} /></span>
          <input className="fld pl-10" placeholder={t('search_teacher')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search_teacher')} />
        </div>
        <span className="text-sm text-slate-500"><b className="text-navy-900">{users.filter((u) => u.role === 'teacher').length}</b> {t('teachers_word')}</span>
        <Btn on={() => setForm(null)}><Icon n="userPlus" s={16} />{t('add_teacher')}</Btn>
      </Card>
      {!teachers.length ? <Card c="p-6"><Empty /></Card> : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {teachers.map((u) => (
            <Card key={u.id} c="p-4 flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <Avatar name={u.full_name || u.email} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-navy-900 truncate">{u.full_name || '—'}</div>
                  <div className="text-xs text-slate-500 truncate">{u.email}</div>
                  {u.phone && <a href={`tel:${u.phone.replace(/[^\d+]/g, '')}`} className="text-xs font-semibold text-navy-600 inline-flex items-center gap-1 mt-0.5"><Icon n="phone" s={12} />{u.phone}</a>}
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap gap-1 items-center"><span className="text-slate-500 mr-1">{t('cls')}:</span>
                  {(u.assigned_classes || []).length ? u.assigned_classes.map((c) => <Badge key={c} k="blue">{clsName(c)}</Badge>) : <Badge k="gray">{t('all_classes')}</Badge>}
                </div>
                <div className="flex flex-wrap gap-1 items-center"><span className="text-slate-500 mr-1">{t('subjects_t')}:</span>
                  {(u.assigned_subjects || []).length ? u.assigned_subjects.map((s) => <Badge key={s} k="green">{t('sub_' + s)}</Badge>) : <Badge k="gray">{t('all_subjects')}</Badge>}
                </div>
              </div>
              <div className="flex gap-2 mt-auto pt-1">
                <Btn kind="ghost" c="flex-1 !min-h-[40px]" on={() => setForm(u)}><Icon n="edit" s={15} />{t('edit')}</Btn>
                <button onClick={() => remove(u)} className={'rounded-xl min-h-[40px] px-3 text-sm font-semibold inline-flex items-center gap-1.5 ' + 'ring-1 ring-slate-200 text-rose-600 hover:bg-rose-50'} aria-label={t('delete_teacher')}>
                  <Icon n="trash" s={15} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {form !== undefined && (
        <TeacherForm teacher={form} list={users} onClose={() => setForm(undefined)}
          onSaved={(c) => { setForm(undefined); toast(t('saved')); load(); if (c) setCreds(c); }} />
      )}
      {creds && <CredentialsModal creds={creds} onClose={() => setCreds(null)} />}
      {confirmDialog}
    </div>
  );
}
