import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty, Seg } from '../../components/ui.jsx';
import { useConfirm } from '../../components/ConfirmDelete.jsx';
import { useApp } from '../../context.js';
import { ROLES, UsersService, loginLabel } from '../../services/usersService.js';
import { AccountForm, CredentialsModal, needsStudents } from '../../components/AccountForm.jsx';

const ROLE_COLOR = { admin: 'blue', teacher: 'green', parent: 'yellow', student: 'gray' };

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
    try { const r = await UsersService.remove(u.id, t); toast(r.queued ? t('saved_offline') : t('removed')); load(); return true; } catch (e) { toast(e.message); return false; }
  }, { title: t('del_account'), note: t('del_account_note') });

  if (!users) return <Card c="p-6 text-center text-slate-500">{t('loading')}</Card>;
  const count = (r) => users.filter((u) => u.role === r).length;
  const list = users.filter((u) => (fl === 'all' || u.role === fl)
    && (!q || `${u.full_name || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase().includes(q.toLowerCase())));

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
          <Btn on={() => setForm({ mode: 'create' })}><Icon n="plus" s={16} />{t('add_user')}</Btn>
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
        <AccountForm user={form.mode === 'edit' ? form.user : null} onClose={() => setForm(null)}
          onSaved={(c) => { setForm(null); load(); if (c) setCreds(c); }} />
      )}
      {pw && <AccountForm user={pw} passwordOnly onClose={() => setPw(null)} onSaved={(c) => { setPw(null); load(); if (c) setCreds(c); }} />}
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
          <div className="text-xs text-slate-500 truncate">{loginLabel(u.email) || '—'}{u.phone ? ' · ' + u.phone : ''}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <Badge k={ROLE_COLOR[u.role]}>{t('role_' + u.role)}</Badge>
        {u.pending && <Badge k="yellow"><Icon n="clock" s={11} />{t('waiting_sync')}</Badge>}
        {u.role === 'teacher' && (u.assigned_classes || []).map((c) => <Badge key={c} k="blue">{t('cls' + c)}</Badge>)}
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
