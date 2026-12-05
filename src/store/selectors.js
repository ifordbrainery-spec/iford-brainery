// Derived values: grades, ranks, fee status, class averages, attendance per day.
import { CURM, EXAMS, FEE_MONTHS, FEE_RATE, SUBJ } from '../data/constants.js';

export const gradeOf = (p) => p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B+" : p >= 60 ? "B" : p >= 50 ? "C+" : p >= 40 ? "C" : p >= 30 ? "D+" : p >= 20 ? "D" : "E";

export function feeOf(s, paid) {
  if (s.batch === "2027") return { months: [], overall: "na", dueMonths: [], due: 0 };
  const months = FEE_MONTHS.map((m) => ({ m, st: paid.has(s.id + "|" + m) ? "paid" : m < CURM ? "overdue" : m === CURM ? "pending" : "upcoming" }));
  const dueMonths = months.filter((x) => x.st === "overdue" || x.st === "pending").map((x) => x.m);
  return { months, dueMonths, due: dueMonths.length * FEE_RATE[s.cls], overall: months.some((x) => x.st === "overdue") ? "overdue" : months.some((x) => x.st === "pending") ? "pending" : "paid" };
}

export function examRows(state, exId, cls) {
  const ex = EXAMS.find((e) => e.id === exId);
  const m = state.marks[exId] || {};
  const rows = state.students.filter((s) => s.cls === cls).sort((a, b) => a.roll - b.roll).map((s) => {
    const sm = m[s.id] || {};
    const vals = SUBJ.map((k) => sm[k]);
    const complete = vals.every((v) => v != null && v !== "");
    const total = vals.reduce((a, v) => a + (+v || 0), 0);
    const pct = complete ? total / (ex.max * 6) * 100 : null;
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
  return o && SUBJ.every((k) => o[k] != null && o[k] !== "");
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
