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
};

export function setSchool(state) {
  cfg = {
    classes: [...(state.classes || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true })),
    subjects: state.settings?.subjects || [],
    feeCats: state.settings?.fee_categories || [],
    admissionYear: state.settings?.admission_year || new Date().getFullYear() + 1,
    pointCats: state.pointCats || [],
  };
}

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
