// Loads the sample data (57 students, attendance, marks, fees, points, fest…) into Supabase.
// Parent notifications are created by the database triggers as the rows go in.
//   npm run seed            → only if the database is empty
//   npm run seed -- --force → deletes existing rows first
// Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env (service role bypasses RLS).
import { createClient } from '@supabase/supabase-js';
import { makeSeed } from '../src/data/sampleData.js';

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const force = process.argv.includes('--force');

async function insert(table, rows) {
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await db.from(table).insert(rows.slice(i, i + 1000));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  console.log(`  ${table}: ${rows.length}`);
}

const { count, error: cErr } = await db.from('students').select('*', { count: 'exact', head: true });
if (cErr) throw cErr;
if (count > 0 && !force) {
  console.log(`Database already has ${count} students. Run with --force to replace everything.`);
  process.exit(0);
}
if (force) {
  // children first (foreign keys)
  for (const t of ['student_private', 'notifications', 'points', 'homework_done', 'attendance', 'marks', 'payments', 'fee_payments', 'fest_fund_payments', 'fee_targets', 'remarks', 'applicants', 'posts', 'students']) {
    const { error } = await db.from(t).delete().not('created_at', 'is', null);
    if (error) throw new Error(`clear ${t}: ${error.message}`);
  }
  const { error: feErr } = await db.from('fest_editions').delete().neq('id', ''); // teams, programs, participants, results go with it
  if (feErr) throw new Error(`clear fest: ${feErr.message}`);
  const { error: ttErr } = await db.from('timetable').delete().neq('class', '');
  if (ttErr) throw new Error(`clear timetable: ${ttErr.message}`);
}

const s = makeSeed();
console.log('Seeding…');
// school configuration (schema.sql already inserted these defaults; upsert keeps them in sync)
for (const [t, rows] of [
  ['classes', s.classes.map((c) => ({ id: c.id, name: c.name, sort: c.sort }))],
  ['app_settings', Object.entries(s.settings).map(([key, value]) => ({ key, value }))],
  ['point_categories', s.pointCats.map((c) => ({ id: c.id, title: c.title, group_name: c.group, default_points: c.points }))],
]) {
  const { error } = await db.from(t).upsert(rows);
  if (error) throw new Error(`${t}: ${error.message}`);
}
// exams with their subjects & max marks per class (upgrade 005)
{
  const { error } = await db.from('exams').upsert(s.exams.map((e, i) => ({ id: e.id, exam_category: e.cat === 'kitab' ? 'kitab' : 'school', exam_type: e.type || 'other', name: e.name, start_date: e.date || null, end_date: e.end || null, academic_year: e.year || null, default_max: e.max || 100, sort: e.sort ?? i + 1 })));
  if (error) throw new Error(`exams: ${error.message}`);
  const { error: dErr } = await db.from('exam_subjects').delete().in('exam_id', s.exams.map((e) => e.id));
  if (dErr) throw new Error(`exam_subjects: ${dErr.message}`);
  await insert('exam_subjects', s.exams.flatMap((e) => Object.entries(e.subjects || {}).flatMap(([cls, l]) => l.map((x, i) => ({ exam_id: e.id, class: cls, subject: x.sub, max_marks: x.max, sort: i })))));
}
await insert('students', s.students.map((x) => ({
  id: x.id, class: x.cls, roll: x.roll, name: x.name, dob: x.dob, blood: x.blood, address: x.address,
  father: x.father, mother: x.mother, phone: x.phone, emergency: x.emergency, photo: x.photo, batch: x.batch || null, history: x.history,
  adm_no: x.adm_no, whatsapp: x.whatsapp, guardian: x.guardian, occupation: x.occupation, addr: x.addr, prev_school: x.prev_school,
})));
await insert('student_private', Object.entries(s.private || {}).map(([sid, p]) => ({ student_id: sid, aadhaar: p.aadhaar || null, medical_notes: p.medical || null })));
await insert('posts', s.posts.map((p) => ({ id: p.id, type: p.type, class: p.cls, subject: p.sub || null, title: p.title, body: p.body, date: p.date, due: p.due || null, link: p.link || null, pinned: !!p.pinned })));
await insert('timetable', (s.timetable || []).map((r) => ({ class: r.cls, weekday: r.wd, period: r.p, subject: r.sub || null, teacher: r.teacher || null })));
await insert('applicants', s.applicants.map((a) => ({ id: a.id, name: a.name, class: a.cls, prev_school: a.prev, dob: a.dob, parent: a.parent, phone: a.phone, address: a.address, status: a.status, applied_on: a.date, year: a.year || null })));
const att = [];
for (const [k, rec] of Object.entries(s.attendance)) {
  const [date, cls, period] = k.split('|');
  for (const [sid, status] of Object.entries(rec)) att.push({ date, class: cls, period: +period, student_id: sid, status });
}
await insert('attendance', att);
const mk = [];
for (const [exam, bySt] of Object.entries(s.marks)) for (const [sid, o] of Object.entries(bySt)) for (const [subject, marks] of Object.entries(o)) mk.push({ exam_id: exam, student_id: sid, subject, marks });
await insert('marks', mk);
await insert('payments', s.payments.map((p) => ({ receipt_no: p.no, student_id: p.sid, category: p.cat || 'tuition', month: p.month, amount: p.amount, paid_on: p.date, mode: p.mode })));
// Academic Fee & SPARENZA Fest Fund installments, and students' own targets (upgrade 013)
const feeRow = (p) => ({ id: p.id, student_id: p.sid, amount: p.amount, paid_on: p.date, method: p.mode, remarks: p.remarks || null, receipt_no: p.no, academic_year: p.year, author: p.by || null });
await insert('fee_payments', s.feePays.filter((p) => p.kind === 'academic').map(feeRow));
await insert('fest_fund_payments', s.feePays.filter((p) => p.kind === 'fund').map(feeRow));
await insert('fee_targets', Object.entries(s.feeTargets || {}).map(([k, v]) => ({ kind: k.split('|')[0], student_id: k.split('|')[1], academic_year: s.settings.academic_year || '2026-27', amount: v.amount, plan: v.plan })));
await insert('points', s.points.map((p) => ({ id: p.id, student_id: p.sid, delta: p.delta, category: p.cat, title: p.title || null, reason: p.reason, date: p.date, author: p.by })));
await insert('remarks', s.remarks.map((r) => ({ id: r.id, student_id: r.sid, author: r.by, date: r.date, text: r.text })));
// SPARENZA fest (demo edition with teams, programs, chest numbers and results)
{
  const f = s.fest;
  await insert('fest_editions', f.editions.map((e) => ({ id: e.id, name: e.name, year: e.year, start_date: e.start || null, end_date: e.end || null, rules: e.rules })));
  await insert('fest_teams', f.teams.map((t) => ({ id: t.id, edition_id: t.ed, name: t.name, color: t.color, captain: t.captain || null, sort: t.sort })));
  await insert('fest_categories', f.cats.map((c) => ({ id: c.id, edition_id: c.ed, name: c.name, sort: c.sort })));
  await insert('fest_programs', f.programs.map((p) => ({ id: p.id, edition_id: p.ed, name: p.name, category_id: p.cat, stage: p.stage, kind: p.kind, max_per_team: p.max, sort: p.sort })));
  await insert('fest_participants', f.parts.map((p) => ({ id: p.id, edition_id: p.ed, chest_no: p.chest, team_id: p.team, category_id: p.cat || null, student_id: p.sid || null, name: p.name, class: p.cls || null })));
  await insert('fest_entries', f.entries.map((e) => ({ program_id: e.prog, participant_id: e.part })));
  await insert('fest_results', f.results.map((r) => ({ id: r.id, program_id: r.prog, position: r.pos, grade: r.grade, participant_id: r.part, team_id: r.team })));
}
const { error: qErr } = await db.rpc('sync_receipt_seq');
if (qErr) throw qErr;
console.log('Done.');
