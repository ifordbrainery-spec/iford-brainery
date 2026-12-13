// Admin → Teachers: add / edit / remove teacher logins with phone, assigned classes and subjects.
// A teacher account is a normal login (profiles.role = 'teacher'), so they can sign in right away.
// Assigned classes/subjects limit what the teacher sees, and the database lets them save attendance
// and timetable only for their classes, and marks only for their classes & subjects (supabase/upgrade_009_roles_teachers.sql). Empty = all classes / all subjects.
import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty } from '../../components/ui.jsx';
import { useConfirm } from '../../components/ConfirmDelete.jsx';
import { useApp } from '../../context.js';
import { classList } from '../../lib/school.js';
import { UsersService, loginLabel } from '../../services/usersService.js';
import { AccountForm, CredentialsModal } from '../../components/AccountForm.jsx';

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
    try { const r = await UsersService.remove(u.id, t); toast(r.queued ? t('saved_offline') : t('removed')); load(); return true; } catch (e) { toast(e.message); return false; }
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
                  <div className="text-xs text-slate-500 truncate">{t('login_id')}: {loginLabel(u.email)}</div>
                  {u.pending && <Badge k="yellow"><Icon n="clock" s={11} />{t('waiting_sync')}</Badge>}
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
                <button type="button" onClick={() => setForm(u)} aria-label={`${t('edit')} — ${u.full_name || loginLabel(u.email)}`} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl ring-1 ring-slate-200 bg-white min-h-[40px] text-sm font-semibold text-navy-700 hover:bg-slate-50"><Icon n="edit" s={15} />{t('edit')}</button>
                <button onClick={() => remove(u)} className="rounded-xl min-h-[40px] px-3 text-sm font-semibold inline-flex items-center gap-1.5 ring-1 ring-slate-200 text-rose-600 hover:bg-rose-50" aria-label={`${t('delete_teacher')} — ${u.full_name || loginLabel(u.email)}`} title={t('delete_teacher')}>
                  <Icon n="trash" s={15} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {form !== undefined && (
        <AccountForm user={form} fixedRole="teacher" onClose={() => setForm(undefined)}
          onSaved={(c) => { setForm(undefined); load(); if (c) setCreds(c); }} />
      )}
      {creds && <CredentialsModal creds={creds} onClose={() => setCreds(null)} />}
      {confirmDialog}
    </div>
  );
}
