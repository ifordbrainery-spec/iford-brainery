import { admissionYear } from '../lib/school.js';
// Pure state transitions for every user action. App.jsx passes each action to
// DataService.apply() as well, so the same change is written to Supabase.
import { makeSeed } from '../data/sampleData.js';
import { uid } from '../lib/utils.js';
import { notifyFor } from './notify.js';
import { emptyFest } from '../lib/fest.js';

// replace-or-add by id
const upsert = (list, items) => { const ids = new Set(items.map((x) => x.id)); return [...(list || []).filter((x) => !ids.has(x.id)), ...items]; };

// SPARENZA fest actions (see lib/fest.js for the data shape)
function festReducer(f, a) {
  switch (a.type) {
    case 'FEST_ED_SAVE': return { ...f, editions: upsert(f.editions, [a.e]) };
    case 'FEST_ED_DEL': {
      const progs = new Set(f.programs.filter((p) => p.ed === a.id).map((p) => p.id));
      const keep = (x) => x.ed !== a.id;
      return { editions: f.editions.filter((e) => e.id !== a.id), teams: f.teams.filter(keep), cats: f.cats.filter(keep), programs: f.programs.filter(keep), parts: f.parts.filter(keep), entries: f.entries.filter((e) => !progs.has(e.prog)), results: f.results.filter((r) => !progs.has(r.prog)) };
    }
    case 'FEST_TEAM_SAVE': return { ...f, teams: upsert(f.teams, [a.t]) };
    case 'FEST_TEAM_DEL': return { ...f, teams: f.teams.filter((x) => x.id !== a.id) };
    case 'FEST_CAT_SAVE': return { ...f, cats: upsert(f.cats, [a.c]) };
    case 'FEST_CAT_DEL': return { ...f, cats: f.cats.filter((x) => x.id !== a.id) };
    case 'FEST_PROG_SAVE': return { ...f, programs: upsert(f.programs, a.list) };
    case 'FEST_PROG_DEL': return { ...f, programs: f.programs.filter((x) => x.id !== a.id), entries: f.entries.filter((e) => e.prog !== a.id), results: f.results.filter((r) => r.prog !== a.id) };
    case 'FEST_PART_SAVE': return { ...f, parts: upsert(f.parts, a.list) };
    case 'FEST_PART_DEL': return { ...f, parts: f.parts.filter((x) => x.id !== a.id), entries: f.entries.filter((e) => e.part !== a.id), results: f.results.filter((r) => r.part !== a.id) };
    case 'FEST_ENTRY_SET': return { ...f, entries: [...f.entries.filter((e) => e.prog !== a.prog), ...a.parts.map((part) => ({ prog: a.prog, part }))] };
    case 'FEST_RESULT_SET': return { ...f, results: [...f.results.filter((r) => r.prog !== a.prog), ...a.results] };
    case 'FEST_RESULT_DEL': return { ...f, results: f.results.filter((r) => r.prog !== a.prog) };
    default: return f;
  }
}

function baseReducer(s, a) {
  switch (a.type) {
    case "ATT": {
      const rec = { ...s.attendance[a.key] || {} };
      if (a.val == null) delete rec[a.sid];
      else rec[a.sid] = a.val;
      return { ...s, attendance: { ...s.attendance, [a.key]: rec } };
    }
    case "ATT_ALL": {
      const rec = { ...s.attendance[a.key] || {} };
      a.sids.forEach((id) => rec[id] = a.val);
      return { ...s, attendance: { ...s.attendance, [a.key]: rec } };
    }
    case "MARK": {
      const ex = { ...s.marks[a.exam] || {} };
      const sm = { ...ex[a.sid] || {} };
      if (a.val === "" || a.val == null) delete sm[a.sub];
      else sm[a.sub] = a.val;
      ex[a.sid] = sm;
      return { ...s, marks: { ...s.marks, [a.exam]: ex } };
    }
    // ── fees: Academic Fee & SPARENZA Fest Fund installments ──
    case "FEE_PAY_SAVE": { // add (with a new receipt number) or edit one installment
      const list = s.feePays || [];
      const isNew = !list.some((p) => p.id === a.p.id);
      return { ...s, seq: isNew ? s.seq + 1 : s.seq, feePays: isNew ? [a.p, ...list] : list.map((p) => (p.id === a.p.id ? a.p : p)) };
    }
    case "FEE_PAY_BULK": // several students at once (Full Paid for selected / all) — one installment each
      return { ...s, seq: s.seq + a.pays.length, feePays: [...a.pays, ...(s.feePays || [])] };
    case "FEE_PAY_DEL":
      return { ...s, feePays: (s.feePays || []).filter((p) => p.id !== a.id) };
    case "FEE_TARGET_SAVE": { // the student's own target / plan; amount null → back to the default
      const ft = { ...(s.feeTargets || {}) };
      const k = `${a.kind}|${a.sid}`;
      if (a.amount == null && !a.plan) delete ft[k];
      else ft[k] = { amount: a.amount == null ? null : +a.amount, plan: a.plan || null };
      return { ...s, feeTargets: ft };
    }
    // ── corrections ──
    case "ATT_CLEAR": { // clear a mistaken day: one period, or (period null) the whole day for the class
      const att = { ...s.attendance };
      Object.keys(att).forEach((k) => {
        const [d, c, p] = k.split("|");
        if (d === a.date && c === a.cls && (a.period == null || +p === +a.period)) delete att[k];
      });
      return { ...s, attendance: att };
    }
    case "MARK_CLEAR": { // all marks of one student in one exam
      const ex = { ...(s.marks[a.exam] || {}) };
      delete ex[a.sid];
      return { ...s, marks: { ...s.marks, [a.exam]: ex } };
    }
    case "POST_SAVE": // edit a homework item / notice / study material
      return { ...s, posts: s.posts.map((p) => (p.id === a.post.id ? { ...p, ...a.post } : p)) };
    case "REMARK_SAVE":
      return { ...s, remarks: s.remarks.map((r) => (r.id === a.r.id ? { ...r, ...a.r } : r)) };
    case "REMARK_DEL":
      return { ...s, remarks: s.remarks.filter((r) => r.id !== a.id) };
    case "APP_SAVE":
      return { ...s, applicants: s.applicants.map((x) => (x.id === a.app.id ? { ...x, ...a.app } : x)) };
    case "APP_DEL":
      return { ...s, applicants: s.applicants.filter((x) => x.id !== a.id) };
    case "POST":
      return { ...s, posts: [a.post, ...s.posts] };
    case "DEL_POST":
      return { ...s, posts: s.posts.filter((p) => p.id !== a.id) };
    case "REMARK":
      return { ...s, remarks: [a.r, ...s.remarks] };
    case "APP":
      return { ...s, applicants: [a.app, ...s.applicants] };
    case "APP_ST":
      return { ...s, applicants: s.applicants.map((x) => x.id === a.id ? { ...x, status: a.status } : x) };
    case "ENROLL": {
      const ap = s.applicants.find((x) => x.id === a.id);
      if (!ap || ap.enrolled || !a.student) return s;
      return { ...s, students: [...s.students, a.student], applicants: s.applicants.map((x) => x.id === a.id ? { ...x, status: "admitted", enrolled: a.student.id } : x) };
    }
    case "PHOTO":
      return { ...s, students: s.students.map((x) => x.id === a.sid ? { ...x, photo: a.data } : x) };
    case "DONE": {
      const k = a.sid + "|" + a.pid;
      const done = { ...s.done };
      if (done[k]) delete done[k];
      else done[k] = 1;
      return { ...s, done };
    }
    case "RESET":
      return { ...makeSeed(), notifyLocally: s.notifyLocally };
    case "LOAD":
      return a.state;
    default:
      return s;
  }
}

export function prepareAction(s, a) {
  if (a.type === "ENROLL") {
    const ap = s.applicants.find((x) => x.id === a.id);
    if (!ap || ap.enrolled) return a;
    const roll = Math.max(0, ...s.students.filter((x) => x.cls === ap.cls).map((x) => x.roll)) + 1;
    const nm = typeof ap.name === "object" ? ap.name : { en: ap.name, ml: ap.name };
    const student = { id: "s" + uid(), cls: ap.cls, roll, name: nm, dob: ap.dob, blood: "—", address: ap.address, father: ap.parent, mother: "—", phone: ap.phone, emergency: { name: ap.parent, phone: ap.phone }, photo: null, batch: String(ap.year || admissionYear()), history: [{ year: "2026", cls: "—", note: { en: "Previous school: " + ap.prev, ml: "മുൻ സ്കൂൾ: " + ap.prev } }] };
    return { ...a, student };
  }
  if (a.type === "DONE") return { ...a, on: !s.done[a.sid + "|" + a.pid] };
  return a;
}

// Points, notifications and realtime updates; then (demo mode only) the parent notification
// that the database would create for the same action.
export function reducer(s, a) {
  let n;
  switch (a.type) {
    case 'POINT_ADD':
    case 'POINT_UPSERT':
      n = { ...s, points: [a.p, ...s.points.filter((x) => x.id !== a.p.id)].sort((x, y) => y.date.localeCompare(x.date)) };
      break;
    case 'POINT_SAVE': // edit an entry (activity, points, reason, date)
      n = { ...s, points: s.points.map((x) => (x.id === a.p.id ? { ...x, ...a.p } : x)).sort((x, y) => y.date.localeCompare(x.date)) };
      break;
    case 'POINT_DEL':
      n = { ...s, points: s.points.filter((x) => x.id !== a.id) };
      break;
    case 'NOTIF_READ': {
      const read = { ...s.notifRead };
      a.ids.forEach((id) => { read[id] = 1; });
      n = { ...s, notifRead: read };
      break;
    }
    case 'NOTIF_UPSERT': { // from Supabase Realtime: new/changed notification is unread again
      const read = { ...s.notifRead };
      delete read[a.n.id];
      n = { ...s, notifications: [a.n, ...s.notifications.filter((x) => x.id !== a.n.id)], notifRead: read };
      break;
    }
    // ── Settings (admin) and point activities (admin & teachers) ──
    case 'CLASS_SAVE': {
      const ex = s.classes.some((c) => c.id === a.c.id);
      n = { ...s, classes: ex ? s.classes.map((c) => (c.id === a.c.id ? a.c : c)) : [...s.classes, a.c] };
      break;
    }
    case 'CLASS_DEL': { // only for a class with no students (Settings blocks the rest; so does the database)
      const cp = { ...(s.settings.class_periods || {}) };
      delete cp[a.id];
      n = {
        ...s,
        classes: s.classes.filter((c) => c.id !== a.id),
        applicants: s.applicants.filter((x) => x.cls !== a.id),
        posts: s.posts.filter((x) => x.cls !== a.id),
        attendance: Object.fromEntries(Object.entries(s.attendance).filter(([k]) => k.split('|')[1] !== a.id)),
        timetable: (s.timetable || []).filter((r) => r.cls !== a.id),
        exams: (s.exams || []).map((e) => { if (!e.subjects?.[a.id]) return e; const sub = { ...e.subjects }; delete sub[a.id]; return { ...e, subjects: sub }; }),
        settings: { ...s.settings, class_periods: cp },
      };
      break;
    }
    case 'SETTING_SAVE':
      n = { ...s, settings: { ...s.settings, [a.key]: a.value } };
      break;
    case 'PCAT_SAVE': {
      const ex = s.pointCats.some((c) => c.id === a.c.id);
      n = { ...s, pointCats: ex ? s.pointCats.map((c) => (c.id === a.c.id ? a.c : c)) : [...s.pointCats, a.c] };
      break;
    }
    case 'PCAT_DEL':
      n = { ...s, pointCats: s.pointCats.filter((c) => c.id !== a.id) };
      break;
    // ── exams, timetable, promotion ──
    case 'EXAM_SAVE':
      n = { ...s, exams: [...(s.exams || []).filter((x) => x.id !== a.e.id), a.e] };
      break;
    case 'EXAM_DEL': {
      const marks = { ...s.marks };
      delete marks[a.id];
      n = { ...s, exams: (s.exams || []).filter((x) => x.id !== a.id), marks };
      break;
    }
    case 'POST_PIN':
      n = { ...s, posts: s.posts.map((x) => (x.id === a.id ? { ...x, pinned: a.pinned } : x)) };
      break;
    case 'TT_SAVE': // replace the whole weekly timetable of one class
      n = { ...s, timetable: [...(s.timetable || []).filter((r) => r.cls !== a.cls), ...a.rows] };
      break;
    case 'PROMOTE': { // move students to another class with new roll numbers (after the existing ones)
      let roll = Math.max(0, ...s.students.filter((x) => x.cls === a.to && !a.ids.includes(x.id)).map((x) => x.roll));
      const order = s.students.filter((x) => a.ids.includes(x.id)).sort((x, y) => x.roll - y.roll).map((x) => x.id);
      const newRoll = Object.fromEntries(order.map((id) => [id, ++roll]));
      n = {
        ...s,
        students: s.students.map((x) => (a.ids.includes(x.id)
          ? { ...x, cls: a.to, roll: newRoll[x.id], history: [{ year: a.year, cls: x.cls, note: a.note }, ...(x.history || [])] }
          : x)),
        settings: a.newYear ? { ...s.settings, academic_year: a.newYear } : s.settings,
      };
      break;
    }
    case 'STUDENT_SAVE': { // add or edit a student; private = {aadhaar, medical} (staff only)
      const st = { ...a.s };
      if (a.priv) st.aadhaar_last4 = a.priv.aadhaar ? a.priv.aadhaar.slice(-4) : null;
      const exists = s.students.some((x) => x.id === st.id);
      n = {
        ...s,
        students: exists ? s.students.map((x) => (x.id === st.id ? st : x)) : [...s.students, st],
        private: a.priv ? { ...(s.private || {}), [st.id]: a.priv } : s.private,
      };
      break;
    }
    case 'STUDENT_DEL': { // a student and everything that belongs to them (the database does the same in delete_student)
      const id = a.id;
      const priv = { ...(s.private || {}) };
      delete priv[id];
      const att = {};
      Object.entries(s.attendance).forEach(([k, rec]) => {
        if (!(id in rec)) { att[k] = rec; return; }
        const r = { ...rec }; delete r[id];
        if (Object.keys(r).length) att[k] = r;
      });
      n = {
        ...s,
        students: s.students.filter((x) => x.id !== id),
        attendance: att,
        marks: Object.fromEntries(Object.entries(s.marks).map(([ex, m]) => { const c = { ...m }; delete c[id]; return [ex, c]; })),
        payments: s.payments.filter((p) => p.sid !== id),
        feePays: (s.feePays || []).filter((p) => p.sid !== id),
        feeTargets: Object.fromEntries(Object.entries(s.feeTargets || {}).filter(([k]) => !k.endsWith('|' + id))),
        remarks: s.remarks.filter((r) => r.sid !== id),
        points: (s.points || []).filter((p) => p.sid !== id),
        notifications: (s.notifications || []).filter((x) => x.sid !== id),
        done: Object.fromEntries(Object.entries(s.done || {}).filter(([k]) => !k.startsWith(id + '|'))),
        private: priv,
        applicants: s.applicants.map((x) => (x.enrolled === id ? { ...x, enrolled: null } : x)),
        fest: s.fest ? { ...s.fest, parts: s.fest.parts.map((p) => (p.sid === id ? { ...p, sid: null } : p)) } : s.fest,
      };
      break;
    }
    case 'FEST_LOAD': // fresh fest data (Supabase Realtime)
      n = { ...s, fest: a.fest };
      break;
    case 'NOTIF_DEL':
      n = { ...s, notifications: s.notifications.filter((x) => x.id !== a.id) };
      break;
    default:
      if (a.type.startsWith('FEST_')) { n = { ...s, fest: festReducer(s.fest || emptyFest(), a) }; break; }
      n = baseReducer(s, a);
  }
  return n !== s && s.notifyLocally ? notifyFor(s, n, a) : n;
}
