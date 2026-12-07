// SPARENZA fest: editions, teams, categories, programs, participants (chest numbers),
// registrations, results — and the scoring (team totals, category breakdown, individual champions).
//
// state.fest = {
//   editions:  [{ id, name: {en, ml}, year, start, end, rules }]
//   teams:     [{ id, ed, name: {en, ml}, color, captain, sort }]
//   cats:      [{ id, ed, name: {en, ml}, sort }]
//   programs:  [{ id, ed, name: {en, ml}, cat, stage: 'stage'|'off', kind: 'ind'|'grp', max, sort }]
//   parts:     [{ id, ed, chest, team, cat, sid|null, name: {en, ml}, cls }]      ← participants
//   entries:   [{ prog, part }]                                                    ← who takes part in a program
//   results:   [{ id, prog, pos: 1|2|3|null, grade: 'A'|'B'|'C'|null, part|null, team }]
// }
// settings.fest_live (show the live scoreboard to parents, students and the public)
// settings.fest_edition (the edition shown everywhere; the newest one when not set)

export const GRADES = ['A', 'B', 'C'];
export const POSITIONS = [1, 2, 3];
export const TEAM_COLORS = ['#2a347e', '#0f766e', '#b45309', '#be123c', '#6d28d9', '#047857', '#1d4ed8', '#9d174d', '#4d7c0f', '#c2410c'];

// points for 1st/2nd/3rd and for grades A/B/C, separately for individual and group items
export const DEFAULT_RULES = {
  ind: [5, 3, 1],
  grp: [10, 6, 3],
  gradeInd: { A: 5, B: 3, C: 1 },
  gradeGrp: { A: 5, B: 3, C: 1 },
};

export const emptyFest = () => ({ editions: [], teams: [], cats: [], programs: [], parts: [], entries: [], results: [] });

const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id));

export const rulesOf = (ed) => {
  const r = ed?.rules || {};
  return {
    ind: POSITIONS.map((p, i) => num(r.ind?.[i], DEFAULT_RULES.ind[i])),
    grp: POSITIONS.map((p, i) => num(r.grp?.[i], DEFAULT_RULES.grp[i])),
    gradeInd: Object.fromEntries(GRADES.map((g) => [g, num(r.gradeInd?.[g], DEFAULT_RULES.gradeInd[g])])),
    gradeGrp: Object.fromEntries(GRADES.map((g) => [g, num(r.gradeGrp?.[g], DEFAULT_RULES.gradeGrp[g])])),
  };
};
const num = (v, d) => (v === '' || v == null || Number.isNaN(+v) ? d : +v);

// the edition shown: settings.fest_edition, else the newest
export function currentEdition(fest, settings) {
  const eds = fest?.editions || [];
  return eds.find((e) => e.id === settings?.fest_edition) || [...eds].sort((a, b) => (b.year || 0) - (a.year || 0) || String(b.start || '').localeCompare(String(a.start || '')))[0] || null;
}

// Everything for one edition, with lookups.
export function festView(fest, edId) {
  const f = fest || emptyFest();
  const of = (l) => (l || []).filter((x) => x.ed === edId);
  const teams = of(f.teams).sort(bySort);
  const cats = of(f.cats).sort(bySort);
  const programs = of(f.programs).sort(bySort);
  const progIds = new Set(programs.map((p) => p.id));
  const parts = of(f.parts).sort((a, b) => String(a.chest).localeCompare(String(b.chest), undefined, { numeric: true }));
  const entries = (f.entries || []).filter((e) => progIds.has(e.prog));
  const results = (f.results || []).filter((r) => progIds.has(r.prog));
  const map = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
  const resultsOf = {};
  results.forEach((r) => (resultsOf[r.prog] ||= []).push(r));
  Object.values(resultsOf).forEach((l) => l.sort((a, b) => (a.pos || 9) - (b.pos || 9) || GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade)));
  const entriesOf = {};
  entries.forEach((e) => (entriesOf[e.prog] ||= []).push(e.part));
  return {
    ed: (f.editions || []).find((e) => e.id === edId) || null,
    teams, cats, programs, parts, entries, results,
    team: map(teams), cat: map(cats), prog: map(programs), part: map(parts),
    resultsOf, entriesOf,
  };
}

export const isDone = (v, progId) => !!v.resultsOf[progId]?.length;

// points one result earns (position + grade bonus), by the edition's rules
export function resultPoints(r, prog, rules) {
  const grp = prog?.kind === 'grp';
  const posPts = r.pos ? (grp ? rules.grp : rules.ind)[r.pos - 1] || 0 : 0;
  const gradePts = r.grade ? (grp ? rules.gradeGrp : rules.gradeInd)[r.grade] || 0 : 0;
  return posPts + gradePts;
}

// team a result counts for: the group's team, or the participant's team
export const resultTeam = (v, r) => (v.prog[r.prog]?.kind === 'grp' ? r.team : v.part[r.part]?.team || r.team);

// ranks with ties: 10, 10, 8 → 1, 1, 3
const rank = (rows, key = 'pts') => {
  rows.sort((a, b) => b[key] - a[key] || (b.firsts || 0) - (a.firsts || 0));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1][key] === r[key] ? rows[i - 1].rank : i + 1; });
  return rows;
};

export function scoreboard(v) {
  const rules = rulesOf(v.ed);
  const T = Object.fromEntries(v.teams.map((t) => [t.id, { team: t, pts: 0, byCat: {}, firsts: 0, seconds: 0, thirds: 0, grades: 0 }]));
  const P = {};
  v.results.forEach((r) => {
    const prog = v.prog[r.prog];
    if (!prog) return;
    const pts = resultPoints(r, prog, rules);
    const tid = resultTeam(v, r);
    const row = T[tid];
    if (row) {
      row.pts += pts;
      row.byCat[prog.cat] = (row.byCat[prog.cat] || 0) + pts;
      if (r.pos === 1) row.firsts++; else if (r.pos === 2) row.seconds++; else if (r.pos === 3) row.thirds++;
      if (r.grade) row.grades++;
    }
    // individual champions: only individual items
    if (prog.kind === 'ind' && r.part && v.part[r.part]) {
      const pr = (P[r.part] ||= { part: v.part[r.part], pts: 0, firsts: 0, items: 0 });
      pr.pts += pts; pr.items++;
      if (r.pos === 1) pr.firsts++;
    }
  });
  const teams = rank(Object.values(T));
  const champions = {};
  v.cats.forEach((c) => { champions[c.id] = rank(Object.values(P).filter((x) => x.part.cat === c.id && x.pts > 0)); });
  const done = v.programs.filter((p) => isDone(v, p.id)).length;
  return { rules, teams, champions, done, total: v.programs.length, max: Math.max(1, ...teams.map((x) => x.pts)) };
}

// "Abdul Basith A (Class 7)" / "Team"
export const whoName = (v, r, tx) => {
  if (v.prog[r.prog]?.kind === 'grp') return tx(v.team[r.team]?.name) || '—';
  return tx(v.part[r.part]?.name) || '—';
};

// next free chest number: after the largest in this team's hundred-block (101, 102… / 201…), else overall
export function nextChest(v, teamId) {
  const used = new Set(v.parts.map((p) => String(p.chest)));
  const ti = v.teams.findIndex((t) => t.id === teamId);
  let n = ti >= 0 ? (ti + 1) * 100 + 1 : 1;
  const inBlock = v.parts.filter((p) => p.team === teamId).map((p) => +p.chest).filter((x) => Number.isFinite(x));
  if (inBlock.length) n = Math.max(...inBlock) + 1;
  while (used.has(String(n))) n++;
  return String(n);
}

// how many of a team's participants are registered for a program
export const teamCount = (v, progId, teamId) => (v.entriesOf[progId] || []).filter((pid) => v.part[pid]?.team === teamId).length;

// bulk paste: one program per line; "Name (English) | പേര് (മലയാളം)" or tab-separated
export function parseBulk(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [en, ml] = l.split(/\s*[|\t]\s*/);
    const e = (en || '').replace(/^\d+[.)]\s*/, '').trim();
    return { en: e, ml: (ml || '').trim() || e };
  }).filter((x) => x.en);
}
