// Derived values: grades, ranks, fee status, class averages, attendance per day.
import { CURM, FEE_MONTHS } from '../data/constants.js';
import { academicYear, admissionYear, examCat, examMax, examSetup, exams, feeDefault, feeSetup, findExam, periodCount, subjects } from '../lib/school.js';

export const gradeOf = (p) => p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B+" : p >= 60 ? "B" : p >= 50 ? "C+" : p >= 40 ? "C" : p >= 30 ? "D+" : p >= 20 ? "D" : "E";

// Fees: every fee category (monthly or one-time) that has an amount for the student's class.
// paid = Set of "studentId|category|month" ("once" as the month for one-time fees).
// Students who join in the coming admission year owe nothing in the current year.
// ── fees: Academic Fee & SPARENZA Fest Fund ──
// account = target (the student's own amount, else the class/general default) and installments.
//   paid    = sum of installments this academic year
//   balance = what is still to pay (never below 0); extra = paid beyond the target
//   monthly plan: due now = target × months so far ÷ months − paid
// status: paid · ontrack (monthly plan, up to date) · partial · pending · overdue · na (not charged)
export function accountOf(state, s, kind) {
  const year = academicYear();
  const pays = (state.feePays || []).filter((p) => p.sid === s.id && p.kind === kind && (!p.year || p.year === year))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.no || '').localeCompare(String(a.no || '')));
  const own = state.feeTargets?.[`${kind}|${s.id}`];
  const newBatch = s.batch && String(s.batch) === String(admissionYear());
  const setup = feeSetup()[kind];
  const target = newBatch ? 0 : own?.amount != null ? +own.amount : feeDefault(kind, s.cls);
  const plan = kind === 'academic' ? own?.plan || setup.plan || 'yearly' : 'yearly';
  const paid = pays.reduce((a, p) => a + (+p.amount || 0), 0);
  const balance = Math.max(target - paid, 0);
  const extra = Math.max(paid - target, 0);
  const months = Math.max(1, Math.min(+setup.months || FEE_MONTHS.length, FEE_MONTHS.length));
  const elapsed = Math.min(months, FEE_MONTHS.indexOf(CURM) + 1 || months);
  const expected = plan === 'monthly' ? Math.round((target * elapsed) / months) : target;
  const before = plan === 'monthly' ? Math.round((target * (elapsed - 1)) / months) : 0;
  const perMonth = plan === 'monthly' ? Math.round(target / months) : 0;
  const dueNow = Math.min(balance, Math.max(expected - paid, 0));
  let status;
  if (!target) status = paid ? 'paid' : 'na';
  else if (!balance) status = 'paid';
  else if (plan === 'monthly') status = paid < before ? 'overdue' : paid < expected ? 'pending' : 'ontrack';
  else status = paid ? 'partial' : 'pending';
  return { kind, target, plan, own: !!own, paid, balance, extra, dueNow, perMonth, months, elapsed, status, pays };
}
export const feesOf = (state, s) => ({ academic: accountOf(state, s, 'academic'), fund: accountOf(state, s, 'fund') });

// Subjects of one exam for a class, in this order of preference:
//  1. the subjects set up for this exam & class (Manage exams),
//  2. subjects that already have marks (old exams keep their subjects),
//  3. today's subject list.
export function examSubjects(state, exId, cls) {
  const setup = examSetup(findExam(exId), cls);
  if (setup.length) return setup.map((x) => x.sub);
  const m = state.marks[exId] || {};
  const used = new Set();
  state.students.forEach((st) => { if (st.cls === cls && m[st.id]) Object.keys(m[st.id]).forEach((k) => used.add(k)); });
  const order = subjects(examCat(findExam(exId)));
  return used.size ? [...used].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) : order;
}

// Total of max marks for one class in an exam
export const examMaxTotal = (state, exId, cls) => examSubjects(state, exId, cls).reduce((a, k) => a + examMax(findExam(exId), cls, k), 0);

export function examRows(state, exId, cls) {
  const ex = findExam(exId);
  const m = state.marks[exId] || {};
  const subs = examSubjects(state, exId, cls);
  const maxTotal = subs.reduce((a, k) => a + examMax(ex, cls, k), 0);
  const rows = state.students.filter((s) => s.cls === cls).sort((a, b) => a.roll - b.roll).map((s) => {
    const sm = m[s.id] || {};
    const vals = subs.map((k) => sm[k]);
    const complete = subs.length > 0 && vals.every((v) => v != null && v !== "");
    const total = vals.reduce((a, v) => a + (+v || 0), 0);
    const pct = complete && maxTotal ? total / maxTotal * 100 : null;
    return { s, sm, total, maxTotal, pct, grade: pct == null ? "—" : gradeOf(pct), rank: null };
  });
  const sorted = rows.filter((r) => r.pct != null).sort((a, b) => b.total - a.total);
  let rk = 0, prev = null;
  sorted.forEach((r, i) => {
    if (r.total !== prev) { rk = i + 1; prev = r.total; }
    r.rank = rk;
  });
  return rows;
}

// Class average for one subject, as a percentage of its max marks
export function subjAvg(state, exId, cls, sub) {
  const max = examMax(findExam(exId), cls, sub);
  const m = state.marks[exId] || {};
  const v = state.students.filter((s) => s.cls === cls).map((s) => m[s.id]?.[sub]).filter((x) => x != null && x !== "");
  return v.length ? v.reduce((a, b) => a + +b, 0) / v.length / max * 100 : null;
}

// Exams of the current academic year in which this student has all marks (cat = one stream only)
export const examsWith = (state, sid, cat) => exams(cat).filter((e) => {
  const o = state.marks[e.id]?.[sid];
  const cls = state.students.find((x) => x.id === sid)?.cls;
  const subs = examSubjects(state, e.id, cls);
  return o && subs.length && subs.every((k) => o[k] != null && o[k] !== "");
});

// Attendance codes: P present · A absent · L late · E leave (excused).
// Period-wise marks use periods 1..n; daily marking uses period 0 ("full day").
export const dayStat = (state, sid, cls, d) => Array.from({ length: periodCount(cls) }, (_, i) => state.attendance[`${d}|${cls}|${i + 1}`]?.[sid] || null);
export const dayMark = (state, sid, cls, d) => state.attendance[`${d}|${cls}|0`]?.[sid] || null;

// One status for the day: the daily mark if there is one, else derived from the periods
// (absent if absent in every marked period, late/partly absent shown as L, leave if all leave).
export function dayStatus(state, sid, cls, d) {
  const daily = dayMark(state, sid, cls, d);
  if (daily) return daily;
  const ps = dayStat(state, sid, cls, d).filter(Boolean);
  if (!ps.length) return null;
  if (ps.every((v) => v === 'E')) return 'E';
  if (ps.every((v) => v === 'A' || v === 'E')) return 'A';
  if (ps.some((v) => v === 'A' || v === 'L')) return 'L';
  return 'P';
}

// Present-share for a list of statuses; leave days don't count against the student.
export function attPct(statuses) {
  const c = { P: 0, A: 0, L: 0, E: 0 };
  statuses.forEach((v) => { if (v) c[v]++; });
  const n = c.P + c.L + c.A;
  return { ...c, pct: n ? Math.round((c.P + c.L) / n * 100) : null };
}

export function lastExamOf(state, sid, cls, cat) {
  const ex = examsWith(state, sid, cat);
  const e = ex[ex.length - 1];
  if (!e) return null;
  const r = examRows(state, e.id, cls).find((x) => x.s.id === sid);
  return { e, r };
}

// ── Points & ranking ──
export const monthRange = (ym) => [ym + '-01', ym + '-' + String(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate()).padStart(2, '0')];

// Sum of points per student in [from, to] (dates as YYYY-MM-DD).
export function pointTotals(points, from, to) {
  const m = {};
  points.forEach((p) => {
    if (p.date < from || p.date > to) return;
    const o = m[p.sid] || (m[p.sid] = { total: 0, plus: 0, minus: 0 });
    o.total += p.delta;
    if (p.delta > 0) o.plus += p.delta; else o.minus -= p.delta;
  });
  return m;
}

// rows: [{ s, total, plus, minus }] → sorted, with competition rank (ties share a rank).
export function rankRows(rows) {
  const name = (s) => (typeof s.name === 'object' ? s.name.en : s.name) || '';
  const out = rows.map((r) => ({ ...r })).sort((a, b) => b.total - a.total || b.plus - a.plus || name(a.s).localeCompare(name(b.s)));
  let rank = 0; let prev = null;
  out.forEach((r, i) => { if (r.total !== prev) { rank = i + 1; prev = r.total; } r.rank = rank; });
  return out;
}

// Day-level attendance for everyone at once (used for percentages, calendars and charts).
//   byStudent[sid][date] = P | A | L | E
//   classDay(cls, date)  = { P, A, L, E, pct } for one class on one day
export function buildDays(attendance) {
  const raw = {};
  Object.entries(attendance).forEach(([k, rec]) => {
    const [d, c, p] = k.split('|');
    Object.entries(rec).forEach(([id, v]) => {
      const o = ((raw[id] ||= {})[d] ||= { c, daily: null, ps: [] });
      if (p === '0') o.daily = v; else o.ps.push(v);
    });
  });
  const byStudent = {};
  const cls = {};
  Object.entries(raw).forEach(([id, m]) => {
    Object.entries(m).forEach(([d, o]) => {
      let v = o.daily;
      if (!v && o.ps.length) {
        v = o.ps.every((x) => x === 'E') ? 'E' : o.ps.every((x) => x === 'A' || x === 'E') ? 'A' : o.ps.some((x) => x === 'A' || x === 'L') ? 'L' : 'P';
      }
      if (!v) return;
      (byStudent[id] ||= {})[d] = v;
      ((cls[o.c] ||= {})[d] ||= []).push(v);
    });
  });
  return { byStudent, classDay: (c, d) => attPct(cls[c]?.[d] || []) };
}
