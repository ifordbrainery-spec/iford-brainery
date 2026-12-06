// Derived values: grades, ranks, fee status, class averages, attendance per day.
import { CURM, EXAMS, FEE_MONTHS } from '../data/constants.js';
import { admissionYear, feeCats, subjects } from '../lib/school.js';

export const gradeOf = (p) => p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B+" : p >= 60 ? "B" : p >= 50 ? "C+" : p >= 40 ? "C" : p >= 30 ? "D+" : p >= 20 ? "D" : "E";

// Fees: every fee category (monthly or one-time) that has an amount for the student's class.
// paid = Set of "studentId|category|month" ("once" as the month for one-time fees).
// Students who join in the coming admission year owe nothing in the current year.
export function feeOf(s, paid) {
  if (s.batch && String(s.batch) === String(admissionYear())) return { items: [], dueItems: [], overall: "na", due: 0 };
  const items = [];
  feeCats().forEach((c) => {
    const amount = +c.amounts?.[s.cls] || 0;
    if (!amount) return;
    if (c.kind === "monthly") {
      // a monthly fee applies from its start month (fees added mid-year don't create back-dues)
      FEE_MONTHS.filter((m) => !c.from || m >= c.from).forEach((m) => items.push({ cat: c.id, m, amount, st: paid.has(`${s.id}|${c.id}|${m}`) ? "paid" : m < CURM ? "overdue" : m === CURM ? "pending" : "upcoming" }));
    } else {
      items.push({ cat: c.id, m: "once", amount, st: paid.has(`${s.id}|${c.id}|once`) ? "paid" : "pending" });
    }
  });
  const dueItems = items.filter((x) => x.st === "overdue" || x.st === "pending");
  return {
    items, dueItems,
    due: dueItems.reduce((a, x) => a + x.amount, 0),
    overall: !items.length ? "na" : items.some((x) => x.st === "overdue") ? "overdue" : dueItems.length ? "pending" : "paid",
  };
}

// Subjects of one exam for a class: the ones that already have marks, otherwise today's subject list
// (so adding or removing a subject later never breaks old results).
export function examSubjects(state, exId, cls) {
  const m = state.marks[exId] || {};
  const used = new Set();
  state.students.forEach((st) => { if (st.cls === cls && m[st.id]) Object.keys(m[st.id]).forEach((k) => used.add(k)); });
  const order = subjects();
  return used.size ? [...used].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) : order;
}

export function examRows(state, exId, cls) {
  const ex = EXAMS.find((e) => e.id === exId);
  const m = state.marks[exId] || {};
  const subs = examSubjects(state, exId, cls);
  const rows = state.students.filter((s) => s.cls === cls).sort((a, b) => a.roll - b.roll).map((s) => {
    const sm = m[s.id] || {};
    const vals = subs.map((k) => sm[k]);
    const complete = subs.length > 0 && vals.every((v) => v != null && v !== "");
    const total = vals.reduce((a, v) => a + (+v || 0), 0);
    const pct = complete ? total / (ex.max * subs.length) * 100 : null;
    return { s, sm, total, pct, grade: pct == null ? "—" : gradeOf(pct), rank: null };
  });
  const sorted = rows.filter((r) => r.pct != null).sort((a, b) => b.total - a.total);
  let rk = 0, prev = null;
  sorted.forEach((r, i) => {
    if (r.total !== prev) {
      rk = i + 1;
      prev = r.total;
    }
    r.rank = rk;
  });
  return rows;
}

export function subjAvg(state, exId, cls, sub) {
  const ex = EXAMS.find((e) => e.id === exId);
  const m = state.marks[exId] || {};
  const v = state.students.filter((s) => s.cls === cls).map((s) => m[s.id]?.[sub]).filter((x) => x != null && x !== "");
  return v.length ? v.reduce((a, b) => a + +b, 0) / v.length / ex.max * 100 : null;
}

export const examsWith = (state, sid) => EXAMS.filter((e) => {
  const o = state.marks[e.id]?.[sid];
  const cls = state.students.find((x) => x.id === sid)?.cls;
  const subs = examSubjects(state, e.id, cls);
  return o && subs.length && subs.every((k) => o[k] != null && o[k] !== "");
});

export const dayStat = (state, sid, cls, d) => [1, 2, 3, 4, 5, 6].map((p) => state.attendance[`${d}|${cls}|${p}`]?.[sid] || null);

export function lastExamOf(state, sid, cls) {
  const ex = examsWith(state, sid);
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
