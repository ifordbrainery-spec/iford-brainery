// School configuration that admins can change from the Settings page:
// classes, subjects, fee categories, the admission year, and point activities.
//
// The current values are loaded with the rest of the data (tables `classes`,
// `app_settings`, `point_categories`) and published here by App.jsx on every render
// (setSchool), so helpers and selectors anywhere can read them without prop-drilling.

let cfg = {
  classes: [],          // [{ id: '7', name: {en, ml}, sort }]
  subjects: [],         // [{ id: 'mal', name: {en, ml} }]
  feeCats: [],          // [{ id: 'tuition', name: {en, ml}, kind: 'monthly' | 'once', amounts: { '7': 1500 } }]
  admissionYear: 2027,
  pointCats: [],        // [{ id, title: {en, ml}, group, points }]
  exams: [],            // [{ id, name, date, end, year, max, subjects: { [cls]: [{ sub, max }] } }]
  timetable: [],        // [{ cls, wd: 1-6, p: 1-12, sub, teacher }]
  periods: [],          // default schedule for all classes: [{ start: '09:30', end: '10:15' }]
  classPeriods: {},     // own schedule per class (optional): { '7': [{ start, end }, …] }
  academicYear: '2026-27',
  attendanceMode: 'daily', // 'daily' (one mark per day) or 'period' (each period)
};

export function setSchool(state) {
  cfg = {
    classes: [...(state.classes || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true })),
    subjects: state.settings?.subjects || [],
    feeCats: state.settings?.fee_categories || [],
    admissionYear: state.settings?.admission_year || new Date().getFullYear() + 1,
    pointCats: state.pointCats || [],
    exams: [...(state.exams || [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.sort ?? 0) - (b.sort ?? 0)),
    timetable: state.timetable || [],
    periods: state.settings?.periods || [],
    classPeriods: state.settings?.class_periods || {},
    academicYear: state.settings?.academic_year || '2026-27',
    attendanceMode: state.settings?.attendance_mode || 'daily',
  };
}

// ── exams ──
export const academicYear = () => cfg.academicYear;
export const allExams = () => cfg.exams;
const byDate = (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.sort ?? 0) - (b.sort ?? 0);
export const exams = () => cfg.exams.filter((e) => !e.year || e.year === cfg.academicYear).sort(byDate); // current academic year
export const findExam = (id) => cfg.exams.find((e) => e.id === id);
// subjects set up for this exam & class (empty → use the general subject list)
export const examSetup = (exam, cls) => (exam?.subjects?.[cls] || []).filter((x) => x.sub);
export const examMax = (exam, cls, sub) => examSetup(exam, cls).find((x) => x.sub === sub)?.max ?? exam?.max ?? 100;

// ── timetable & periods ──
// cls given → that class's own timings if it has them, else the default schedule
export const periods = (cls) => (cls && cfg.classPeriods[cls]?.length ? cfg.classPeriods[cls] : cfg.periods);
export const hasOwnPeriods = (cls) => !!cfg.classPeriods[cls]?.length;
export const MAX_PERIODS = 12; // P1–P12 (the database allows the same)
export const periodCount = (cls) => Math.min(MAX_PERIODS, Math.max(1, periods(cls).length || 6));
// most periods any class has (for loops that cover every class)
export const maxPeriodCount = () => Math.max(periodCount(), ...Object.keys(cfg.classPeriods).map((c) => periodCount(c)));
// '13:45' → '1:45' (school hours, no am/pm)
export const fmtTime = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); if (!m) return v || ''; const h = +m[1] % 12 || 12; return `${h}:${m[2]}`; };
export const periodTime = (i, cls) => fmtTime(periods(cls)[i]?.start);
export const periodRange = (i, cls) => { const p = periods(cls)[i]; return p ? `${fmtTime(p.start)}–${fmtTime(p.end)}` : ''; };
export const timetableFor = (cls) => cfg.timetable.filter((r) => r.cls === cls);
export const attendanceMode = () => cfg.attendanceMode;

export const classList = () => cfg.classes;
export const classIds = () => cfg.classes.map((c) => c.id);
// first class that has students (sensible default for class pickers)
export const firstClass = (students) => classIds().find((c) => students.some((s) => s.cls === c)) || classIds()[0];
export const classOpts = (t) => cfg.classes.map((c) => [c.id, t('cls' + c.id)]);
export const findClass = (id) => cfg.classes.find((c) => c.id === id);
// Archived subjects / fee categories (active: false) are hidden from new entries but keep their names for old records.
export const subjectList = () => cfg.subjects.filter((s) => s.active !== false);
export const subjects = () => subjectList().map((s) => s.id);
export const findSubject = (id) => cfg.subjects.find((s) => s.id === id);
export const feeCats = () => cfg.feeCats.filter((c) => c.active !== false);
export const findFeeCat = (id) => cfg.feeCats.find((c) => c.id === id);
export const admissionYear = () => cfg.admissionYear;
export const pointCats = () => cfg.pointCats;
export const findPointCat = (id) => cfg.pointCats.find((c) => c.id === id);

// Monthly total a student of this class owes (all monthly categories)
export const monthlyRate = (cls) => feeCats().filter((c) => c.kind === 'monthly').reduce((a, c) => a + (+c.amounts?.[cls] || 0), 0);

// Known point-activity groups get a Malayalam label; anything else is shown as typed.
export const GROUPS = {
  Ibadah: { en: 'Ibadah', ml: 'ഇബാദത്ത്' },
  'Good Deeds': { en: 'Good Deeds', ml: 'നല്ല പ്രവൃത്തികൾ' },
  Academic: { en: 'Academic', ml: 'പഠനം' },
  Social: { en: 'Social', ml: 'സാമൂഹികം' },
  Discipline: { en: 'Discipline', ml: 'അച്ചടക്കം' },
};
export const groupName = (g, lang) => (GROUPS[g] ? GROUPS[g][lang] || g : g || '—');
