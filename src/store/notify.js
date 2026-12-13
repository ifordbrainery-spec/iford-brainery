import { maxPeriodCount } from '../lib/school.js';
// Parent notifications in demo mode. In Supabase mode the database triggers in
// supabase/schema.sql create exactly the same notifications (same kind / data / key).
//   kind: points | remark | marks | attendance | fee
//   key:  one notification per event (e.g. one per child per day for attendance)

const sameData = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Insert or replace a notification; unchanged data keeps it as it was (and read).
export function upsertNotif(s, n) {
  const list = s.notifications || [];
  const old = list.find((x) => x.key === n.key);
  if (old && sameData(old.data, n.data)) return s;
  const fresh = { ...n, id: old ? old.id : n.key, at: n.at || new Date().toISOString() };
  const read = { ...(s.notifRead || {}) };
  delete read[fresh.id];
  return { ...s, notifications: [fresh, ...list.filter((x) => x.key !== n.key)], notifRead: read };
}

export function removeNotif(s, key) {
  if (!(s.notifications || []).some((x) => x.key === key)) return s;
  return { ...s, notifications: s.notifications.filter((x) => x.key !== key) };
}

// Absent / late periods of one child on one day → one notification (removed if all present).
export function attendanceNotif(s, sid, cls, date, at) {
  const absent = []; const late = [];
  for (let p = 0; p <= maxPeriodCount(); p++) { // 0 = full-day (daily) mark
    const v = s.attendance[`${date}|${cls}|${p}`]?.[sid];
    if (v === 'A') absent.push(p);
    if (v === 'L') late.push(p);
  }
  const key = `at|${sid}|${date}`;
  if (!absent.length && !late.length) return removeNotif(s, key);
  return upsertNotif(s, { key, sid, kind: 'attendance', data: { date, absent, late }, at });
}

export const pointNotif = (s, p, at) => upsertNotif(s, { key: 'pt|' + p.id, sid: p.sid, kind: 'points', data: { delta: p.delta, cat: p.cat, title: p.title || null, reason: p.reason || null, date: p.date }, at });
export const remarkNotif = (s, r, at) => upsertNotif(s, { key: 'rm|' + r.id, sid: r.sid, kind: 'remark', data: { text: r.text, by: r.by, date: r.date }, at });
export function marksNotif(s, sid, exam, at) {
  const vals = Object.values(s.marks[exam]?.[sid] || {}).filter((v) => v !== '' && v != null).map(Number);
  return upsertNotif(s, { key: `mk|${sid}|${exam}`, sid, kind: 'marks', data: { exam, total: vals.reduce((a, b) => a + b, 0), count: vals.length }, at });
}
// one installment of the Academic Fee or the SPARENZA Fest Fund → "Fee received"
export const feePayNotif = (s, p, at) => upsertNotif(s, { key: 'fe|' + p.id, sid: p.sid, kind: 'fee', data: { receipt: p.no || null, fee: p.kind, amount: p.amount, date: p.date }, at });

// Called by the reducer after each action (demo mode only).
export function notifyFor(prev, s, a) {
  switch (a.type) {
    case 'ATT':
    case 'ATT_ALL': {
      const [date, cls] = a.key.split('|');
      return (a.sids || [a.sid]).reduce((acc, sid) => attendanceNotif(acc, sid, cls, date), s);
    }
    case 'MARK': return a.val === '' || a.val == null ? s : marksNotif(s, a.sid, a.exam);
    case 'ATT_CLEAR': return s.students.filter((x) => x.cls === a.cls).reduce((acc, st) => attendanceNotif(acc, st.id, a.cls, a.date), s);
    case 'MARK_CLEAR': return removeNotif(s, `mk|${a.sid}|${a.exam}`);
    case 'FEE_PAY_SAVE': return feePayNotif(s, a.p);
    case 'FEE_PAY_BULK': return a.pays.reduce((acc, p) => feePayNotif(acc, p), s);
    case 'FEE_PAY_DEL': return removeNotif(s, 'fe|' + a.id);
    case 'REMARK': case 'REMARK_SAVE': return remarkNotif(s, s.remarks.find((r) => r.id === a.r.id) || a.r);
    case 'REMARK_DEL': return removeNotif(s, 'rm|' + a.id);
    case 'POINT_ADD': return pointNotif(s, a.p);
    case 'POINT_SAVE': return pointNotif(s, s.points.find((x) => x.id === a.p.id) || a.p);
    case 'POINT_DEL': return removeNotif(s, 'pt|' + a.id);
    default: return s;
  }
}
