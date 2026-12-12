// User accounts (who can sign in, with which role, linked to which students).
//
//  • Demo mode:     a sample list kept in this browser.
//  • Supabase mode: roles/links live in the `profiles` table (admins may edit it directly, RLS);
//                   creating a login, resetting a password and removing a login need the
//                   service-role key, so they go through the `admin-users` Edge Function
//                   (supabase/functions/admin-users) — the key never reaches the browser.
import { supabase } from './supabaseClient.js';

export const ROLES = ['admin', 'teacher', 'parent', 'student'];

// Readable temporary password, e.g. "Kp7rx-W4qz"
export function generatePassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const r = new Uint32Array(10);
  crypto.getRandomValues(r);
  const s = [...r].map((n) => abc[n % abc.length]).join('');
  return s.slice(0, 5) + '-' + s.slice(5);
}

export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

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
  async list() { return readDemo(); },
  async create(u) {
    const all = readDemo();
    if (all.some((x) => x.email.toLowerCase() === u.email.toLowerCase())) throw new Error('A user with this email already exists');
    const row = { id: 'u-' + Math.random().toString(36).slice(2, 9), email: u.email.trim(), role: u.role, full_name: u.full_name, student_ids: u.student_ids || [], phone: u.phone || '', assigned_classes: u.assigned_classes || [], assigned_subjects: u.assigned_subjects || [] };
    writeDemo([...all, row]);
    return row;
  },
  async update(id, patch) { writeDemo(readDemo().map((x) => (x.id === id ? { ...x, ...patch } : x))); },
  async setPassword() {},
  // sample-data version: forget a deleted student in parent/student logins (the database does this itself)
  unlinkStudent(sid) { writeDemo(readDemo().map((x) => ({ ...x, student_ids: (x.student_ids || []).filter((i) => i !== sid) }))); },
  async setEmail(id, email) {
    const all = readDemo();
    if (all.some((x) => x.id !== id && x.email.toLowerCase() === email.trim().toLowerCase())) throw new Error('A user with this email already exists');
    writeDemo(all.map((x) => (x.id === id ? { ...x, email: email.trim() } : x)));
  },
  async remove(id) { writeDemo(readDemo().filter((x) => x.id !== id)); },
  // names only, for the timetable's Teacher dropdown
  async teacherNames() { return readDemo().filter((x) => x.role === 'teacher').map((x) => ({ id: x.id, full_name: x.full_name })); },
};

/* ---------------- Supabase ---------------- */
async function callFn(body) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try { const b = await error.context.json(); msg = b.error || msg; } catch (e) { /* keep generic message */ }
    throw new Error(msg);
  }
  return data;
}

const RemoteUsers = {
  mode: 'supabase',
  selfId: null,
  async list() {
    const { data: s } = await supabase.auth.getSession();
    this.selfId = s.session?.user.id || null;
    const { data, error } = await supabase.from('profiles').select('*').order('created_at');
    if (error) throw error;
    return data;
  },
  async create(u) { return callFn({ action: 'create', ...u, email: u.email.trim() }); },
  async update(id, patch) {
    const { error } = await supabase.from('profiles').update(patch).eq('id', id);
    if (error) throw error;
  },
  async setPassword(id, password) { return callFn({ action: 'set_password', id, password }); },
  async setEmail(id, email) { return callFn({ action: 'set_email', id, email: email.trim() }); },
  async remove(id) { return callFn({ action: 'delete', id }); },
  // Names only (no phone / email), for the timetable's Teacher dropdown. Admins and teachers may call it
  // (supabase/upgrade_012_working_week.sql → teacher_names()). Before that upgrade, admins fall back to profiles.
  async teacherNames() {
    const { data, error } = await supabase.rpc('teacher_names');
    if (!error && Array.isArray(data)) return data;
    const r = await supabase.from('profiles').select('id, full_name').eq('role', 'teacher');
    return r.error ? [] : r.data || [];
  },
};

export const UsersService = supabase ? RemoteUsers : LocalUsers;

// Signed-in user changes their own password (Supabase mode).
export async function changeOwnPassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
