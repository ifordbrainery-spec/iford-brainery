// User accounts: who can sign in, with which role, linked to which students / classes / subjects.
//
//  • Demo mode:     a sample list kept in this browser.
//  • Supabase mode: logins are Supabase Auth users, details live in the `profiles` table (shown as the
//                   `app_users` view). The admin adds, edits and removes accounts right in the app through
//                   two database functions — admin_save_user() and admin_delete_user() from
//                   supabase/upgrade_014_offline_inapp_users.sql. No Edge Function, nothing to deploy, and
//                   the database itself checks that the caller is an admin.
//                   Works offline too: the change is saved on this device and sent when the internet is back.
import { supabase } from './supabaseClient.js';
import { DataService } from './dataService.js';
import { isNetworkError, kv, queued } from './offline.js';

export const ROLES = ['admin', 'teacher', 'parent', 'student'];
export const LOGIN_DOMAIN = '@iford.local';

// Readable temporary password, e.g. "Kp7rx-W4qz"
export function generatePassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const r = new Uint32Array(10);
  crypto.getRandomValues(r);
  const s = [...r].map((n) => abc[n % abc.length]).join('');
  return s.slice(0, 5) + '-' + s.slice(5);
}

export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
// Login ID → the address Supabase Auth uses: "Rasheed" → "rasheed@iford.local"; emails stay as they are.
// (The same rule as login_email() in the database.)
export const loginEmail = (id) => { const v = String(id || '').trim().toLowerCase(); return v.includes('@') ? v : v.replace(/\s+/g, '') + LOGIN_DOMAIN; };
export const loginLabel = (email) => (String(email || '').endsWith(LOGIN_DOMAIN) ? String(email).slice(0, -LOGIN_DOMAIN.length) : email || '');
export const validLogin = (id) => /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(loginEmail(id));
export const MIN_PW = 6;
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); }));

// row shape used by the pages
const clean = (u) => ({
  id: u.id, email: u.email || '', role: u.role, full_name: u.full_name || '', phone: u.phone || '',
  student_ids: u.student_ids || [], assigned_classes: u.assigned_classes || [], assigned_subjects: u.assigned_subjects || [],
  pending: !!u.pending,
});
const fromInput = (u, id, oldEmail) => ({
  id, email: u.login ? loginEmail(u.login) : oldEmail || '', role: u.role, full_name: (u.full_name || '').trim(), phone: (u.phone || '').trim(),
  student_ids: ['parent', 'student'].includes(u.role) ? u.student_ids || [] : [],
  assigned_classes: u.role === 'teacher' ? u.assigned_classes || [] : [],
  assigned_subjects: u.role === 'teacher' ? u.assigned_subjects || [] : [],
});
// a clear message for what the database refused
export function userError(e, t) {
  const m = String(e?.message || e || '');
  const k = (m.match(/^(LOGIN_TAKEN|SHORT_PASSWORD|BAD_LOGIN|BAD_PHONE|OWN_ROLE|OWN_ACCOUNT|LAST_ADMIN|NOT_ALLOWED|BAD_ROLE)/) || [])[1];
  if (k && t) return t('ue_' + k.toLowerCase());
  if (/admin_save_user|admin_delete_user|could not find the function/i.test(m) && t) return t('ue_run_014');
  return m;
}
function checkInput(u, list, id, t, creating, password) {
  if (creating || u.login) { // editing with an empty login ID keeps the current one
    if (!validLogin(u.login)) return t ? t('ue_bad_login') : 'BAD_LOGIN';
    if (list.some((x) => x.id !== id && (x.email || '').toLowerCase() === loginEmail(u.login))) return t ? t('ue_login_taken') : 'LOGIN_TAKEN';
  }
  if ((creating || password) && String(password || '').length < MIN_PW) return t ? t('ue_short_password') : 'SHORT_PASSWORD';
  if (u.phone && !/^\+?[0-9 ()-]{6,20}$/.test(u.phone.trim())) return t ? t('ue_bad_phone') : 'BAD_PHONE';
  if (u.role === 'admin' || !creating) {
    const admins = list.filter((x) => x.role === 'admin' && x.id !== id).length;
    if (!admins && u.role !== 'admin') return t ? t('ue_last_admin') : 'LAST_ADMIN';
  }
  return null;
}

/* ---------------- demo ---------------- */
const KEY = 'mhib-users-v3';
const DEMO = [
  { id: 'u-office', email: 'office@iford.example', role: 'admin', full_name: 'Office Admin', student_ids: [] },
  { id: 'u-rasheed', email: 'rasheed@iford.example', role: 'teacher', full_name: 'Rasheed Master', student_ids: [], phone: '9847012345', assigned_classes: ['9'], assigned_subjects: ['mat', 'sci'] },
  { id: 'u-sajna', email: 'sajna@iford.example', role: 'teacher', full_name: 'Sajna Teacher', student_ids: [], phone: '9946023456', assigned_classes: ['7'], assigned_subjects: [] },
  { id: 'u-faisal', email: 'faisal@iford.example', role: 'teacher', full_name: 'Ustad Faisal', student_ids: [], phone: '', assigned_classes: [], assigned_subjects: ['ara'] },
  { id: 'u-p1', email: 'ashraf.parent@example.com', role: 'parent', full_name: 'Ashraf', student_ids: ['s0', 's30'] },
  { id: 'u-p2', email: 'basheer.parent@example.com', role: 'parent', full_name: 'Basheer', student_ids: ['s5'] },
  { id: 'u-s1', email: 'shamil.k@example.com', role: 'student', full_name: 'Muhammed Shamil K', student_ids: ['s0'] },
];
const readDemo = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v; } catch (e) { /* ignore */ } return DEMO; };
const writeDemo = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } };

const LocalUsers = {
  mode: 'local',
  selfId: 'u-office',
  async list() { return readDemo().map(clean); },
  // add (no id) or edit an account; password: required for a new account, empty = keep
  async save(input, password, t) {
    const all = readDemo();
    const id = input.id || 'u-' + Math.random().toString(36).slice(2, 9);
    const err = checkInput(input, all, id, t, !input.id, password);
    if (err) throw new Error(err);
    const row = fromInput(input, id, all.find((x) => x.id === id)?.email);
    writeDemo(input.id ? all.map((x) => (x.id === id ? { ...x, ...row } : x)) : [...all, row]);
    return { id, queued: false };
  },
  async remove(id, t) {
    const all = readDemo();
    const u = all.find((x) => x.id === id);
    if (id === this.selfId) throw new Error(t ? t('ue_own_account') : 'OWN_ACCOUNT');
    if (u?.role === 'admin' && all.filter((x) => x.role === 'admin').length <= 1) throw new Error(t ? t('ue_last_admin') : 'LAST_ADMIN');
    writeDemo(all.filter((x) => x.id !== id));
    return { queued: false };
  },
  // sample-data version: forget a deleted student in parent/student logins (the database does this itself)
  unlinkStudent(sid) { writeDemo(readDemo().map((x) => ({ ...x, student_ids: (x.student_ids || []).filter((i) => i !== sid) }))); },
  async teacherNames() { return readDemo().filter((x) => x.role === 'teacher').map((x) => ({ id: x.id, full_name: x.full_name })); },
};

/* ---------------- Supabase ---------------- */
// The accounts list as last seen, with changes still waiting in the offline queue applied on top.
function withPending(list) {
  let l = list.map(clean);
  queued().forEach(({ a }) => {
    if (a.type === 'USER_SAVE') l = [...l.filter((x) => x.id !== a.u.id), clean({ ...a.u, pending: true })];
    if (a.type === 'USER_DEL') l = l.filter((x) => x.id !== a.id);
  });
  return l;
}

const RemoteUsers = {
  mode: 'supabase',
  selfId: null,
  async list() {
    try { const { data: s } = await supabase.auth.getSession(); this.selfId = s.session?.user.id || this.selfId; } catch (e) { /* offline */ }
    const { data, error } = await supabase.from('profiles').select('*').order('created_at');
    if (error) {
      if (!isNetworkError(error)) throw error;
      return withPending((await kv.get('users')) || []); // offline: the last list seen on this device
    }
    await kv.set('users', data);
    return withPending(data);
  },
  async save(input, password, t) {
    const cached = withPending((await kv.get('users')) || []);
    const id = input.id || newId();
    const err = checkInput(input, cached, id, t, !input.id, password);
    if (err) throw new Error(err);
    const old = cached.find((x) => x.id === id)?.email;
    const u = { ...fromInput(input, id, old), login: input.login ? loginEmail(input.login) : null };
    try {
      const r = await DataService.apply({ type: 'USER_SAVE', u, password: password || null });
      const base = (await kv.get('users')) || [];
      await kv.set('users', [...base.filter((x) => x.id !== id), { ...base.find((x) => x.id === id), ...fromInput(input, id, old) }]);
      return { id, queued: !!r?.queued };
    } catch (e) { throw new Error(userError(e, t)); }
  },
  async remove(id, t) {
    if (id === this.selfId) throw new Error(t ? t('ue_own_account') : 'OWN_ACCOUNT');
    try {
      const r = await DataService.apply({ type: 'USER_DEL', id });
      await kv.set('users', ((await kv.get('users')) || []).filter((x) => x.id !== id));
      return { queued: !!r?.queued };
    } catch (e) { throw new Error(userError(e, t)); }
  },
  // Names only (no phone / email), for the timetable's Teacher dropdown. Admins and teachers may call it.
  async teacherNames() {
    const { data, error } = await supabase.rpc('teacher_names');
    if (!error && Array.isArray(data)) { kv.set('teacher-names', data); return data; }
    const cached = await kv.get('teacher-names');
    if (cached) return cached;
    return withPending((await kv.get('users')) || []).filter((x) => x.role === 'teacher').map((x) => ({ id: x.id, full_name: x.full_name }));
  },
};

export const UsersService = supabase ? RemoteUsers : LocalUsers;

// Signed-in user changes their own password (Supabase mode; needs the internet).
export async function changeOwnPassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
