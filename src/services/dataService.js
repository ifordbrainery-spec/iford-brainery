// The only module that knows where data lives.
//
//  • LocalService     – demo mode: sample data, saved in this browser (localStorage)
//  • SupabaseService  – real mode: Postgres tables from supabase/schema.sql
//
// Both expose the same interface, so the UI never changes:
//   load({family})         → full app state (same shape as data/sampleData.js makeSeed())
//   apply(action)          → persist one reducer action
//   save(state)            → snapshot save (local only)
//   nextReceiptNo(state)   → next fee receipt number
//   subscribe(fn, {family}) → live updates (Supabase Realtime); returns unsubscribe
//   leaderboard(from, to)  → points totals for all students (Supabase, parents/students)
//   flush()                → send the offline queue to Supabase (Supabase mode)
//
// Offline (Supabase mode): a change that can't reach the server — no internet, timeout — is kept in the
// offline queue on this device (src/services/offline.js) and the screen keeps it. flush() sends the queue
// in the original order when the connection is back. While anything is waiting, new changes join the
// queue too, so they always reach the database in the order they were made.
import { makeTempClient, storedSession, supabase } from './supabaseClient.js';
import { dropFirst, enqueue, getStatus, isDuplicate, isNetworkError, kv, loadQueue, queued, setStatus } from './offline.js';
import { makeSeed } from '../data/sampleData.js';

const KEY = 'mhib-proto-v12';

const LocalService = {
  mode: 'local',
  async load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && o.v === 12) return o;
      }
    } catch (e) { /* storage unavailable */ }
    return makeSeed();
  },
  save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  },
  async apply() {},
  async flush() { return { done: 0, failed: [] }; },
  async nextReceiptNo(state) {
    return `MH/26-27/${String(state.seq + 1).padStart(4, '0')}`;
  },
  subscribe() { return () => {}; },
  async loadPublic() { return this.load(); },
  async loadFest() { return (await this.load()).fest; },
  subscribeFest() { return () => {}; },
};

/* ---------------- Supabase ---------------- */

// PostgREST returns at most 1000 rows per request, so page through big tables.
async function fetchAll(table) {
  const size = 1000;
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + size - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < size) return out;
  }
}

const check = ({ error }) => { if (error) throw error; };
// For an edit or delete of one record: Supabase returns no error when row-level security quietly
// skips the row, so ask for the changed rows back and treat "nothing changed" as a failure.
const must = ({ error, data }) => {
  if (error) throw error;
  if (Array.isArray(data) && !data.length) throw new Error('Nothing was changed — the record is gone or this account may not change it (run supabase/upgrade_013_edit_delete_everywhere.sql).');
};

const studentRow = (s) => ({
  id: s.id, class: s.cls, roll: s.roll, name: s.name, dob: s.dob || null, blood: s.blood,
  address: s.address, father: s.father, mother: s.mother, phone: s.phone, emergency: s.emergency,
  ...photoCols(s.photo), batch: s.batch || null, history: s.history || [],
  adm_no: s.adm_no || null, whatsapp: s.whatsapp || null, guardian: s.guardian || null, occupation: s.occupation || null,
  addr: s.addr || null, prev_school: s.prev_school || null,
});
const postRow = (p) => ({
  id: p.id, type: p.type, class: p.cls, subject: p.sub || null, title: p.title, body: p.body,
  date: p.date, due: p.due || null, link: p.link || null, pinned: !!p.pinned,
});
const examRow = (e) => ({ id: e.id, exam_category: e.cat === 'kitab' ? 'kitab' : 'school', exam_type: e.type || 'other', name: e.name, start_date: e.date || null, end_date: e.end || null, academic_year: e.year || null, default_max: e.max || 100, sort: e.sort ?? null });
const applicantRow = (a) => ({
  id: a.id, name: a.name, class: a.cls, prev_school: a.prev, dob: a.dob || null, parent: a.parent,
  phone: a.phone, address: a.address, status: a.status, applied_on: a.date, year: a.year || null,
});
// ── fees: Academic Fee & SPARENZA Fest Fund ──
const FEE_TABLE = { academic: 'fee_payments', fund: 'fest_fund_payments' };
const feePayRow = (p) => ({
  id: p.id, student_id: p.sid, amount: p.amount, paid_on: p.date, method: p.mode, remarks: p.remarks || null,
  receipt_no: p.no || null, academic_year: p.year || null, author: p.by || null,
});
const feePayFromRow = (kind) => (r) => ({
  id: r.id, kind, sid: r.student_id, amount: r.amount, date: r.paid_on, mode: r.method, remarks: r.remarks,
  no: r.receipt_no, year: r.academic_year, by: r.author, legacy: r.legacy || null,
});
const pointFromRow = (r) => ({ id: r.id, sid: r.student_id, delta: r.delta, cat: r.category, title: r.title, reason: r.reason, date: r.date, by: r.author });
const notifFromRow = (r) => ({ id: r.id, sid: r.student_id, kind: r.kind, data: r.data, at: r.created_at, key: r.dedupe_key });
const pcatFromRow = (r) => ({ id: r.id, title: r.title, group: r.group_name, points: r.default_points, sort: r.sort });
const pcatRow = (c) => ({ id: c.id, title: c.title, group_name: c.group || null, default_points: c.points, sort: c.sort ?? null });
// ── SPARENZA fest rows ⇄ app objects ──
const FEST_TABLES = ['fest_editions', 'fest_teams', 'fest_categories', 'fest_programs', 'fest_participants', 'fest_entries', 'fest_results'];
const festEdRow = (e) => ({ id: e.id, name: e.name, year: e.year || null, start_date: e.start || null, end_date: e.end || null, rules: e.rules || null });
const festTeamRow = (t) => ({ id: t.id, edition_id: t.ed, name: t.name, color: t.color || null, captain: t.captain || null, sort: t.sort ?? null });
const festCatRow = (c) => ({ id: c.id, edition_id: c.ed, name: c.name, sort: c.sort ?? null });
const festProgRow = (p) => ({ id: p.id, edition_id: p.ed, name: p.name, category_id: p.cat, stage: p.stage, kind: p.kind, max_per_team: p.max, sort: p.sort ?? null });
const festPartRow = (p) => ({ id: p.id, edition_id: p.ed, chest_no: String(p.chest), team_id: p.team, category_id: p.cat || null, student_id: p.sid || null, name: p.name, class: p.cls || null });
const festResRow = (r) => ({ id: r.id, program_id: r.prog, position: r.pos || null, grade: r.grade || null, participant_id: r.part || null, team_id: r.team });
function festFromRows([eds, teams, cats, progs, parts, entries, results]) {
  return {
    editions: eds.map((r) => ({ id: r.id, name: r.name, year: r.year, start: r.start_date, end: r.end_date, rules: r.rules })),
    teams: teams.map((r) => ({ id: r.id, ed: r.edition_id, name: r.name, color: r.color, captain: r.captain, sort: r.sort })),
    cats: cats.map((r) => ({ id: r.id, ed: r.edition_id, name: r.name, sort: r.sort })),
    programs: progs.map((r) => ({ id: r.id, ed: r.edition_id, name: r.name, cat: r.category_id, stage: r.stage, kind: r.kind, max: r.max_per_team, sort: r.sort })),
    parts: parts.map((r) => ({ id: r.id, ed: r.edition_id, chest: r.chest_no, team: r.team_id, cat: r.category_id, sid: r.student_id, name: r.name, cls: r.class })),
    entries: entries.map((r) => ({ prog: r.program_id, part: r.participant_id })),
    results: results.map((r) => ({ id: r.id, prog: r.program_id, pos: r.position, grade: r.grade, part: r.participant_id, team: r.team_id })),
  };
}
// fest tables are readable by everyone only while the live scoreboard is on; a refused read just means "nothing to show"
const loadFest = async () => festFromRows(await Promise.all(FEST_TABLES.map((t) => fetchAll(t).catch(() => []))));


// ── student photos: no storage bucket ──
// A photo is a small 200 × 200 JPEG data URL (src/lib/photos.js) saved in students.photo_url
// (supabase/upgrade_015_student_photos.sql). Photos uploaded before to the old "photos" bucket stay in the
// photo column and keep showing. Until upgrade 015 is run, the data URL goes into the photo column (text) instead,
// so uploading works straight away.
let noPhotoUrl = false;
function photoCols(p) {
  if (!p) return noPhotoUrl ? { photo: null } : { photo_url: null, photo: null };
  if (String(p).startsWith('data:')) return noPhotoUrl ? { photo: p } : { photo_url: p, photo: null };
  return noPhotoUrl ? { photo: p } : { photo: p, photo_url: null }; // an older bucket link, kept as it is
}
const photoColMissing = (e) => e?.code === 'PGRST204' || e?.code === '42703' || (/photo_url/.test(String(e?.message || '')) && /column/i.test(String(e?.message || '')));
async function withPhotoCols(run) {
  const r = await run();
  if (r.error && !noPhotoUrl && photoColMissing(r.error)) { noPhotoUrl = true; return run(); }
  return r;
}

const SupabaseService = {
  mode: 'supabase',

  // family = parent/student account: also load notifications (staff don't get a bell)
  // staff = admin/teacher: also load the private table (Aadhaar, medical notes)
  async load({ family = false, staff = false } = {}) {
    const [students, attendance, marks, payments, remarks, posts, done, applicants, points, notifs, reads, privRows, classes, settingRows, pcats, examRows, examSubs, ttRows] = await Promise.all([
      fetchAll('students'), fetchAll('attendance'), fetchAll('marks'), fetchAll('payments'), fetchAll('remarks'),
      fetchAll('posts'), fetchAll('homework_done'), fetchAll('applicants'), fetchAll('points'),
      family ? fetchAll('notifications') : [], family ? fetchAll('notification_reads') : [],
      staff ? fetchAll('student_private') : [],
      fetchAll('classes'), fetchAll('app_settings'), fetchAll('point_categories'),
      fetchAll('exams'), fetchAll('exam_subjects'), fetchAll('timetable'),
    ]);
    // fee tables of upgrade 013 (before it is run: the Fees page says so)
    let feeMissing = false;
    const feeLoad = (tbl) => fetchAll(tbl).catch(() => { feeMissing = true; return []; });
    const [feeRows, fundRows, targetRows] = await Promise.all([feeLoad('fee_payments'), feeLoad('fest_fund_payments'), feeLoad('fee_targets')]);
    const year = settingRows.find((r) => r.key === 'academic_year')?.value || '2026-27';
    const fest = await loadFest();
    const att = {};
    attendance.forEach((r) => { (att[`${r.date}|${r.class}|${r.period}`] ||= {})[r.student_id] = r.status; });
    const mk = {};
    marks.forEach((r) => { ((mk[r.exam_id] ||= {})[r.student_id] ||= {})[r.subject] = Number(r.marks); });
    const pays = payments.map((r) => ({ no: r.receipt_no, sid: r.student_id, cat: r.category || 'tuition', month: r.month, amount: r.amount, date: r.paid_on, mode: r.mode }));
    const doneMap = {};
    done.forEach((r) => { doneMap[`${r.student_id}|${r.post_id}`] = 1; });
    return {
      v: 3,
      students: students.map((r) => ({
        id: r.id, cls: r.class, roll: r.roll, name: r.name, dob: r.dob, blood: r.blood, address: r.address,
        father: r.father, mother: r.mother, phone: r.phone, emergency: r.emergency || { name: '', phone: '' },
        photo: r.photo_url || r.photo || null, batch: r.batch, history: r.history || [],
        adm_no: r.adm_no, whatsapp: r.whatsapp, guardian: r.guardian, occupation: r.occupation, addr: r.addr,
        prev_school: r.prev_school, aadhaar_last4: r.aadhaar_last4,
      })),
      attendance: att,
      marks: mk,
      payments: pays, // before upgrade 013 (copied into fee_payments by the upgrade; not counted again)
      feePays: [...feeRows.map(feePayFromRow('academic')), ...fundRows.map(feePayFromRow('fund'))],
      feeTargets: Object.fromEntries(targetRows.filter((r) => r.academic_year === year).map((r) => [`${r.kind}|${r.student_id}`, { amount: r.amount, plan: r.plan }])),
      feeMissing,
      seq: new Set(pays.map((p) => p.no)).size,
      remarks: remarks.map((r) => ({ id: r.id, sid: r.student_id, by: r.author, date: r.date, text: r.text })),
      posts: posts
        .map((r) => ({ id: r.id, type: r.type, cls: r.class, sub: r.subject, title: r.title, body: r.body, date: r.date, due: r.due, link: r.link, pinned: r.pinned }))
        .sort((a, b) => b.date.localeCompare(a.date)),
      applicants: applicants
        .map((r) => ({ id: r.id, name: r.name, cls: r.class, prev: r.prev_school, dob: r.dob, parent: r.parent, phone: r.phone, address: r.address, status: r.status, date: r.applied_on, enrolled: r.enrolled_student_id, year: r.year }))
        .sort((a, b) => b.date.localeCompare(a.date)),
      done: doneMap,
      points: points.map(pointFromRow).sort((a, b) => b.date.localeCompare(a.date)),
      notifications: notifs.map(notifFromRow).sort((a, b) => b.at.localeCompare(a.at)),
      notifRead: Object.fromEntries(reads.map((r) => [r.notification_id, 1])),
      classes: classes.map((r) => ({ id: r.id, name: r.name, sort: r.sort })),
      settings: Object.fromEntries(settingRows.map((r) => [r.key, r.value])),
      pointCats: pcats.map(pcatFromRow),
      exams: examRows.map((r) => {
        const subjects = {};
        examSubs.filter((x) => x.exam_id === r.id).forEach((x) => { (subjects[x.class] ||= []).push({ sub: x.subject, max: x.max_marks, sort: x.sort ?? 0 }); });
        Object.values(subjects).forEach((l) => l.sort((a, b) => a.sort - b.sort));
        return { id: r.id, cat: r.exam_category === 'kitab' ? 'kitab' : 'school', type: r.exam_type || null, name: r.name, date: r.start_date, end: r.end_date, year: r.academic_year, max: r.default_max, sort: r.sort, subjects };
      }),
      timetable: ttRows.map((r) => ({ cls: r.class, wd: r.weekday, p: r.period, sub: r.subject, teacher: r.teacher })),
      fest,
      private: Object.fromEntries(privRows.map((r) => [r.student_id, { aadhaar: r.aadhaar || '', medical: r.medical_notes || '' }])),
    };
  },

  save() {},

  // Anonymous: just what the public admission form needs.
  async loadPublic() {
    const [c, st] = await Promise.all([supabase.from('classes').select('*'), supabase.from('app_settings').select('*')]);
    return {
      classes: (c.data || []).map((r) => ({ id: r.id, name: r.name, sort: r.sort })),
      settings: Object.fromEntries((st.data || []).map((r) => [r.key, r.value])),
      pointCats: [],
    };
  },

  // SPARENZA: all fest tables (the public page re-reads them when something changes)
  loadFest,

  // live fest updates for the public page / portals: calls onChange() after any fest table changes
  subscribeFest(onChange) {
    let timer = null;
    const ch = supabase.channel('fest-' + Math.random().toString(36).slice(2));
    FEST_TABLES.forEach((table) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      clearTimeout(timer); timer = setTimeout(onChange, 400);
    }));
    ch.subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(ch); };
  },

  async leaderboard(from, to) {
    let { data, error } = await supabase.rpc('points_leaderboard', { p_from: from, p_to: to });
    if (error && isNetworkError(error)) { data = await kv.get(`lb:${from}|${to}`); error = data ? null : error; } // offline: last copy
    else if (!error) kv.set(`lb:${from}|${to}`, data);
    if (error) throw error;
    return data.map((r) => ({ s: { id: r.student_id, cls: r.class, roll: r.roll, name: r.name, photo: r.photo }, total: r.total, plus: r.plus, minus: r.minus }));
  },

  // Supabase Realtime: points changed by any teacher, and (for families) new notifications.
  subscribe(onAction, { family = false } = {}) {
    const ch = supabase.channel('live-' + Math.random().toString(36).slice(2));
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'points' }, (e) => {
      if (e.eventType === 'DELETE') onAction({ type: 'POINT_DEL', id: e.old.id });
      else onAction({ type: 'POINT_UPSERT', p: pointFromRow(e.new) });
    });
    if (family) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, (e) => {
        if (e.eventType === 'DELETE') onAction({ type: 'NOTIF_DEL', id: e.old.id });
        else onAction({ type: 'NOTIF_UPSERT', n: notifFromRow(e.new) });
      });
    }
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  },

  async nextReceiptNo() {
    const { data, error } = await supabase.rpc('next_receipt_no');
    if (error && isNetworkError(error)) return offlineReceiptNo(); // offline: a temporary number, editable later
    if (error) throw error;
    return data;
  },

  // Writes run one after another, so fast edits (e.g. typing "4" then "41") land in order.
  // No internet → the change goes to the offline queue (resolves with { queued: true }).
  apply(a) {
    const run = writeQueue.then(async () => {
      await loadQueue();
      if (queued().length || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        await enqueue(a);
        soon();
        return { queued: true };
      }
      try {
        await writeAction(a);
        if (!getStatus().online) setStatus({ online: true });
        return undefined;
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        await enqueue(a);
        setStatus({ online: false });
        return { queued: true };
      }
    });
    writeQueue = run.catch(() => {});
    return run;
  },

  flush,
};

// the database function isn't installed (supabase/upgrade_014_offline_inapp_users.sql not run yet)
const fnMissing = (e) => e?.code === 'PGRST202' || e?.code === '42883' || /could not find the function|function .* does not exist/i.test(String(e?.message || ''));

/* Accounts before upgrade 014 is run — still nothing to deploy:
   • new account: a separate temporary client (no saved session, so the admin stays signed in) creates the login
     with auth.signUp(), then the details go straight into the profiles table (admins may write it: RLS);
   • edit: the profiles row is updated directly (a new login ID or password needs upgrade 014);
   • delete: the profiles row is removed — the login then has no role and sees nothing.
   With "Confirm email" switched on in Supabase Auth, a new login works only after confirmation — run upgrade 014
   to avoid that (it creates confirmed logins and also changes login IDs and passwords). */
async function saveUserWithoutSql(a) {
  const u = a.u;
  const row = { full_name: u.full_name || null, phone: u.phone || null, role: u.role, student_ids: u.student_ids || [], assigned_classes: u.assigned_classes || [], assigned_subjects: u.assigned_subjects || [] };
  const { data: existing } = await supabase.from('profiles').select('id, email').eq('id', u.id).maybeSingle();
  if (existing) {
    if ((u.login && u.login !== existing.email) || a.password) throw new Error('NEEDS_014: changing a login ID or password needs supabase/upgrade_014_offline_inapp_users.sql');
    return must(await supabase.from('profiles').update(row).eq('id', u.id).select('id'));
  }
  const temp = makeTempClient();
  const { data, error } = await temp.auth.signUp({ email: u.login, password: a.password, options: { data: { full_name: u.full_name || null } } });
  if (error) throw (/registered|exists/i.test(error.message) ? new Error('LOGIN_TAKEN: ' + u.login) : error);
  if (!data?.user?.id || (Array.isArray(data.user.identities) && !data.user.identities.length)) throw new Error('LOGIN_TAKEN: ' + u.login);
  try { await temp.auth.signOut({ scope: 'local' }); } catch (e) { /* nothing stored */ }
  return must(await supabase.from('profiles').upsert({ id: data.user.id, email: u.login, ...row }).select('id'));
}

// "MH/OFF/LQ3K9" — receipt number given while offline (the receipt can be edited later)
const offlineReceiptNo = () => 'MH/OFF/' + Date.now().toString(36).toUpperCase().slice(-6);

/* Send the offline queue, oldest first. Stops at the first network error (the rest waits for the next try).
   A change the database refuses (rules, bad data) is taken out of the queue and reported in status.failed;
   the same change sent twice (duplicate key) counts as saved. Needs a Supabase session: after an offline-only
   login the status says "sign in to sync" until the person signs in again. */
let flushing = null;
let timer = null;
function soon() { clearTimeout(timer); timer = setTimeout(() => { if (typeof navigator === 'undefined' || navigator.onLine !== false) flush().catch(() => {}); }, 1500); }
async function flush() {
  await loadQueue();
  if (flushing) return flushing;
  if (!queued().length) { if (getStatus().needsLogin) setStatus({ needsLogin: false }); return { done: 0, failed: [] }; }
  flushing = (async () => {
    let session = null;
    try { session = (await supabase.auth.getSession()).data?.session || null; } catch (e) { /* offline */ }
    if (!session) {
      const st = storedSession();
      if (st?.refresh_token) {
        try { session = (await supabase.auth.setSession({ access_token: st.access_token, refresh_token: st.refresh_token })).data?.session || null; } catch (e) { /* offline */ }
      }
    }
    if (!session) {
      if (!storedSession()) setStatus({ needsLogin: true }); // signed in offline only: sign in again to send
      return { done: 0, failed: [], waiting: true };
    }
    setStatus({ syncing: true, needsLogin: false });
    let done = 0;
    const failed = [];
    while (queued().length) {
      const item = queued()[0];
      if (item.uid && item.uid !== session.user?.id) { setStatus({ needsLogin: true }); break; } // made by someone else on this device
      try {
        await writeAction(item.a);
      } catch (e) {
        if (isNetworkError(e)) { setStatus({ online: false }); break; }
        if (!isDuplicate(e)) { console.error('offline change refused', item.a.type, e); failed.push({ type: item.a.type, msg: e.message || String(e), at: item.at }); }
      }
      await dropFirst();
      done++;
    }
    const left = queued().length;
    setStatus({ syncing: false, failed: failed.length ? [...getStatus().failed, ...failed].slice(-20) : getStatus().failed, ...(left ? {} : { online: true, lastSync: new Date().toISOString() }) });
    return { done, failed, left };
  })();
  try { return await flushing; } finally { flushing = null; }
}

let writeQueue = Promise.resolve();

// Write one reducer action to the database. Throwing makes the app reload from the server.
async function writeAction(a) {
  const db = supabase;
  switch (a.type) {
    case 'ATT': {
      const [date, cls, period] = a.key.split('|');
      const k = { date, class: cls, period: +period, student_id: a.sid };
      if (a.val == null) return check(await db.from('attendance').delete().match(k));
      return check(await db.from('attendance').upsert({ ...k, status: a.val }));
    }
    case 'ATT_ALL': {
      if (!a.sids.length) return;
      const [date, cls, period] = a.key.split('|');
      return check(await db.from('attendance').upsert(a.sids.map((sid) => ({ date, class: cls, period: +period, student_id: sid, status: a.val }))));
    }
    case 'MARK': {
      const k = { exam_id: a.exam, student_id: a.sid, subject: a.sub };
      if (a.val === '' || a.val == null) return check(await db.from('marks').delete().match(k));
      return check(await db.from('marks').upsert({ ...k, marks: a.val }));
    }
    // ── accounts (Users & logins, Teachers): database functions of supabase/upgrade_014 ──
    case 'USER_SAVE': {
      const u = a.u;
      const { error } = await db.rpc('admin_save_user', {
        p_id: u.id, p_login: u.login, p_password: a.password || null, p_role: u.role, p_full_name: u.full_name || null,
        p_phone: u.phone || null, p_student_ids: u.student_ids || [], p_classes: u.assigned_classes || [], p_subjects: u.assigned_subjects || [],
      });
      if (error && fnMissing(error)) return saveUserWithoutSql(a); // upgrade 014 not run yet
      if (error) throw error;
      return undefined;
    }
    case 'USER_DEL': {
      const { error } = await db.rpc('admin_delete_user', { p_id: a.id });
      if (error && fnMissing(error)) return must(await db.from('profiles').delete().eq('id', a.id).select('id')); // no role = no access
      if (error) throw error;
      return undefined;
    }
    case 'FEE_PAY_BULK': { // only this account's table (Academic Fee or SPARENZA Fest Fund), 500 rows per request
      const tbl = FEE_TABLE[a.kind];
      if (a.pays.some((p) => p.kind !== a.kind)) throw new Error('Mixed fee accounts in one bulk payment');
      for (let i = 0; i < a.pays.length; i += 500) must(await db.from(tbl).insert(a.pays.slice(i, i + 500).map(feePayRow)).select('id'));
      return undefined;
    }
    case 'FEE_PAY_SAVE': // add or edit one installment
      return must(await db.from(FEE_TABLE[a.p.kind]).upsert(feePayRow(a.p)).select('id'));
    case 'FEE_PAY_DEL':
      return must(await db.from(FEE_TABLE[a.kind]).delete().eq('id', a.id).select('id'));
    case 'FEE_TARGET_SAVE': {
      const { data: st } = await db.from('app_settings').select('value').eq('key', 'academic_year').maybeSingle();
      const k = { student_id: a.sid, kind: a.kind, academic_year: st?.value || '2026-27' };
      if (a.amount == null && !a.plan) return check(await db.from('fee_targets').delete().match(k));
      return must(await db.from('fee_targets').upsert({ ...k, amount: a.amount, plan: a.plan || null }).select('student_id'));
    }
    case 'ATT_CLEAR': {
      const k = { date: a.date, class: a.cls };
      if (a.period != null) k.period = +a.period;
      return check(await db.from('attendance').delete().match(k));
    }
    case 'MARK_CLEAR':
      return check(await db.from('marks').delete().match({ exam_id: a.exam, student_id: a.sid }));
    case 'POST_SAVE':
      return must(await db.from('posts').update(postRow(a.post)).eq('id', a.post.id).select('id'));
    case 'REMARK_SAVE':
      return must(await db.from('remarks').update({ text: a.r.text, date: a.r.date }).eq('id', a.r.id).select('id'));
    case 'REMARK_DEL':
      return must(await db.from('remarks').delete().eq('id', a.id).select('id'));
    case 'APP_SAVE': {
      const row = applicantRow(a.app);
      delete row.id;
      return must(await db.from('applicants').update(row).eq('id', a.app.id).select('id'));
    }
    case 'APP_DEL':
      return must(await db.from('applicants').delete().eq('id', a.id).select('id'));
    case 'POST':
      return check(await db.from('posts').insert(postRow(a.post)));
    case 'DEL_POST':
      return must(await db.from('posts').delete().eq('id', a.id).select('id'));
    case 'REMARK':
      return check(await db.from('remarks').insert({ id: a.r.id, student_id: a.r.sid, author: a.r.by, date: a.r.date, text: a.r.text }));
    case 'APP':
      return check(await db.from('applicants').insert(applicantRow(a.app)));
    case 'APP_ST':
      return check(await db.from('applicants').update({ status: a.status }).eq('id', a.id));
    case 'ENROLL':
      check(await withPhotoCols(() => db.from('students').insert(studentRow(a.student))));
      return check(await db.from('applicants').update({ status: 'admitted', enrolled_student_id: a.student.id }).eq('id', a.id));
    case 'PHOTO': // add / change (data URL) or remove (null) one student's photo
      return must(await withPhotoCols(() => db.from('students').update(photoCols(a.data)).eq('id', a.sid).select('id')));
    case 'STUDENT_SAVE': {
      check(await withPhotoCols(() => db.from('students').upsert(studentRow(a.s))));
      if (!a.priv) return undefined;
      return check(await db.from('student_private').upsert({ student_id: a.s.id, aadhaar: a.priv.aadhaar || null, medical_notes: a.priv.medical || null }));
    }
    case 'CLASS_SAVE':
      return check(await db.from('classes').upsert({ id: a.c.id, name: a.c.name, sort: a.c.sort ?? null }));
    case 'CLASS_DEL': // removes its applications, notices, timetable & exam setup too (supabase/upgrade_010…sql)
      return check(await db.rpc('delete_class', { p_id: a.id }));
    case 'STUDENT_DEL': { // attendance, marks, fees, points… removed; logins & fest entries unlinked — in one transaction
      check(await db.rpc('delete_student', { p_id: a.id }));
      return undefined;
    }
    case 'SETTING_SAVE':
      return check(await db.from('app_settings').upsert({ key: a.key, value: a.value }));
    case 'PCAT_SAVE':
      return check(await db.from('point_categories').upsert(pcatRow(a.c)));
    case 'PCAT_DEL':
      return check(await db.from('point_categories').delete().eq('id', a.id));
    case 'EXAM_SAVE': {
      check(await db.from('exams').upsert(examRow(a.e)));
      check(await db.from('exam_subjects').delete().eq('exam_id', a.e.id));
      const rows = Object.entries(a.e.subjects || {}).flatMap(([cls, l]) => l.map((x, i) => ({ exam_id: a.e.id, class: cls, subject: x.sub, max_marks: x.max, sort: i })));
      return rows.length ? check(await db.from('exam_subjects').insert(rows)) : undefined;
    }
    case 'EXAM_DEL': // its marks and subject setup go with it
      check(await db.from('marks').delete().eq('exam_id', a.id));
      check(await db.from('exam_subjects').delete().eq('exam_id', a.id));
      return must(await db.from('exams').delete().eq('id', a.id).select('id'));
    case 'TT_SAVE':
      check(await db.from('timetable').delete().eq('class', a.cls));
      return a.rows.length ? check(await db.from('timetable').insert(a.rows.map((r) => ({ class: r.cls, weekday: r.wd, period: r.p, subject: r.sub || null, teacher: r.teacher || null })))) : undefined;
    case 'PROMOTE': {
      const { error } = await db.rpc('promote_students', { p_ids: a.ids, p_to: a.to, p_year: a.year, p_note: a.note, p_new_year: a.newYear || null });
      if (error) throw error;
      return undefined;
    }
    // ── SPARENZA fest ──
    case 'FEST_ED_SAVE':
      return check(await db.from('fest_editions').upsert(festEdRow(a.e)));
    case 'FEST_ED_DEL':
      return check(await db.from('fest_editions').delete().eq('id', a.id)); // teams, programs, participants, results go with it (cascade)
    case 'FEST_TEAM_SAVE':
      return check(await db.from('fest_teams').upsert(festTeamRow(a.t)));
    case 'FEST_TEAM_DEL':
      return check(await db.from('fest_teams').delete().eq('id', a.id));
    case 'FEST_CAT_SAVE':
      return check(await db.from('fest_categories').upsert(festCatRow(a.c)));
    case 'FEST_CAT_DEL':
      return check(await db.from('fest_categories').delete().eq('id', a.id));
    case 'FEST_PROG_SAVE':
      for (let i = 0; i < a.list.length; i += 500) check(await db.from('fest_programs').upsert(a.list.slice(i, i + 500).map(festProgRow)));
      return undefined;
    case 'FEST_PROG_DEL':
      return check(await db.from('fest_programs').delete().eq('id', a.id));
    case 'FEST_PART_SAVE':
      for (let i = 0; i < a.list.length; i += 500) check(await db.from('fest_participants').upsert(a.list.slice(i, i + 500).map(festPartRow)));
      return undefined;
    case 'FEST_PART_DEL':
      return check(await db.from('fest_participants').delete().eq('id', a.id));
    case 'FEST_ENTRY_SET':
      check(await db.from('fest_entries').delete().eq('program_id', a.prog));
      return a.parts.length ? check(await db.from('fest_entries').insert(a.parts.map((p) => ({ program_id: a.prog, participant_id: p })))) : undefined;
    case 'FEST_RESULT_SET':
      check(await db.from('fest_results').delete().eq('program_id', a.prog));
      return a.results.length ? check(await db.from('fest_results').insert(a.results.map(festResRow))) : undefined;
    case 'FEST_RESULT_DEL':
      return check(await db.from('fest_results').delete().eq('program_id', a.prog));
    case 'POST_PIN':
      return check(await db.from('posts').update({ pinned: a.pinned }).eq('id', a.id));
    case 'POINT_ADD':
      return check(await db.from('points').insert({
        id: a.p.id, student_id: a.p.sid, delta: a.p.delta, category: a.p.cat, title: a.p.title || null, reason: a.p.reason, date: a.p.date, author: a.p.by,
      }));
    case 'POINT_SAVE':
      return must(await db.from('points').update({ delta: a.p.delta, category: a.p.cat, title: a.p.title || null, reason: a.p.reason || null, date: a.p.date }).eq('id', a.p.id).select('id'));
    case 'POINT_DEL':
      return must(await db.from('points').delete().eq('id', a.id).select('id'));
    case 'NOTIF_READ': {
      const { data: sess } = await db.auth.getSession();
      const uid = sess.session?.user.id;
      if (!uid || !a.ids.length) return undefined;
      return check(await db.from('notification_reads').upsert(a.ids.map((id) => ({ notification_id: id, user_id: uid })), { ignoreDuplicates: true }));
    }
    case 'DONE': {
      const k = { student_id: a.sid, post_id: a.pid };
      if (a.on) return check(await db.from('homework_done').insert(k));
      return check(await db.from('homework_done').delete().match(k));
    }
    default:
      return undefined;
  }
}

export const DataService = supabase ? SupabaseService : LocalService;
