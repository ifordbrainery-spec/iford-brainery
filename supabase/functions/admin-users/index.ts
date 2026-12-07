// Edge Function: admin-only account management.
// Deploy:  supabase functions deploy admin-users
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
//
// POST body (JSON):
//   { action: "create", email, password, role, full_name, student_ids, phone?, assigned_classes?, assigned_subjects? }
//   { action: "set_password", id, password }
//   { action: "set_email", id, email }          (change a login ID; also updates profiles.email)
//   { action: "delete", id }
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ROLES = ['admin', 'teacher', 'parent', 'student'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // 1. Who is calling? (their own JWT)
  const caller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: 'Not signed in' }, 401);

  // 2. Must be an admin
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: me } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (me?.role !== 'admin') return json({ error: 'Only admins can manage users' }, 403);

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const pwOk = (p: unknown) => typeof p === 'string' && p.length >= 8;
  const strList = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 50) : []);
  const emailOk = (e: unknown) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  switch (body.action) {
    case 'create': {
      const { email, password, role, full_name, student_ids, phone } = body;
      if (!emailOk(email)) return json({ error: 'Invalid email' }, 400);
      if (!pwOk(password)) return json({ error: 'Password must be at least 8 characters' }, 400);
      if (!ROLES.includes(role)) return json({ error: 'Invalid role' }, 400);
      const ids = Array.isArray(student_ids) ? student_ids.map(String) : [];

      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) return json({ error: error.message }, 400);

      const { error: pErr } = await admin.from('profiles').insert({
        id: data.user.id, email, role, full_name: full_name || null, student_ids: ids,
        phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
        assigned_classes: role === 'teacher' ? strList(body.assigned_classes) : [],
        assigned_subjects: role === 'teacher' ? strList(body.assigned_subjects) : [],
      });
      if (pErr) {
        await admin.auth.admin.deleteUser(data.user.id); // don't leave a login without a role
        return json({ error: pErr.message }, 400);
      }
      return json({ id: data.user.id, email, role, full_name, student_ids: ids });
    }

    case 'set_email': {
      if (!emailOk(body.email)) return json({ error: 'Invalid email' }, 400);
      const { error } = await admin.auth.admin.updateUserById(String(body.id), { email: body.email, email_confirm: true });
      if (error) return json({ error: error.message }, 400);
      await admin.from('profiles').update({ email: body.email }).eq('id', String(body.id));
      return json({ ok: true });
    }

    case 'set_password': {
      if (!pwOk(body.password)) return json({ error: 'Password must be at least 8 characters' }, 400);
      const { error } = await admin.auth.admin.updateUserById(String(body.id), { password: body.password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    case 'delete': {
      if (body.id === user.id) return json({ error: 'You cannot remove your own account' }, 400);
      const { error } = await admin.auth.admin.deleteUser(String(body.id)); // profile row is removed by ON DELETE CASCADE
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    default:
      return json({ error: 'Unknown action' }, 400);
  }
});
