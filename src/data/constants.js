// Fixed settings: period times, academic-year months, exam calendar.
// Classes, subjects, fee categories, admission year and point activities are managed in the app
// (Settings page) — their starting values are the DEFAULT_* lists below.
import { HOLIDAY_WD, TODAY, parseD } from '../lib/utils.js';
import { periodCount, subjects, timetableFor } from '../lib/school.js';

export const SUBJ = ["mal", "eng", "ara", "mat", "sci", "soc"]; // ids of the default subjects (sample data)

export const DEFAULT_CLASSES = [
  { id: "6", name: { en: "Class 6", ml: "ക്ലാസ് 6" }, sort: 6 },
  { id: "7", name: { en: "Class 7", ml: "ക്ലാസ് 7" }, sort: 7 },
  { id: "9", name: { en: "Class 9", ml: "ക്ലാസ് 9" }, sort: 9 },
];
export const DEFAULT_SETTINGS = {
  admission_year: 2027,
  academic_year: "2026-27",
  attendance_mode: "daily",
  periods: null, // filled below
  subjects: [
    // school subjects
    { id: "mal", stream: "school", name: { en: "Malayalam", ml: "മലയാളം" } },
    { id: "eng", stream: "school", name: { en: "English", ml: "ഇംഗ്ലീഷ്" } },
    { id: "ara", stream: "school", name: { en: "Arabic", ml: "അറബിക്" } },
    { id: "mat", stream: "school", name: { en: "Mathematics", ml: "ഗണിതം" } },
    { id: "sci", stream: "school", name: { en: "Science", ml: "ശാസ്ത്രം" } },
    { id: "soc", stream: "school", name: { en: "Social Science", ml: "സാമൂഹ്യശാസ്ത്രം" } },
    // kitab subjects (edit in Settings → Subjects)
    { id: "fiq", stream: "kitab", name: { en: "Fiqh", ml: "ഫിഖ്ഹ്" } },
    { id: "aqd", stream: "kitab", name: { en: "Aqeedah", ml: "അഖീദ" } },
    { id: "akh", stream: "kitab", name: { en: "Akhlaq", ml: "അഖ്‌ലാഖ്" } },
    { id: "taj", stream: "kitab", name: { en: "Tajweed", ml: "തജ്‌വീദ്" } },
    { id: "tha", stream: "kitab", name: { en: "Thareekh", ml: "താരീഖ്" } },
  ],
  // Academic Fee & SPARENZA Fest Fund defaults (upgrade 013). amounts = own target per class (optional)
  fee_setup: { academic: { amount: 5000, plan: "yearly", months: 10, amounts: {} }, fund: { amount: 5000, amounts: {} } },
  // old monthly fee categories: kept only so that payments made before upgrade 013 keep their names
  fee_categories: [
    { id: "tuition", name: { en: "Monthly fee", ml: "മാസഫീസ്" }, kind: "monthly", amounts: { "6": 1300, "7": 1500, "9": 1800 } },
    { id: "exam", name: { en: "Exam fee", ml: "പരീക്ഷാ ഫീസ്" }, kind: "once", amounts: { "6": 300, "7": 300, "9": 400 } },
  ],
};


export const FEE_MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"];

export const CURM = TODAY.slice(0, 7) < FEE_MONTHS[0] ? FEE_MONTHS[0] : TODAY.slice(0, 7) > FEE_MONTHS[9] ? FEE_MONTHS[9] : TODAY.slice(0, 7);


// Default exams for a new install (managed in the app afterwards: Marks & exams → Manage exams)
// Two exam streams (see lib/school.js EXAM_TYPES). Ids t1/t2/an/ut1… are kept from earlier versions.
export const DEFAULT_EXAMS = [
  // Kitab exams
  { id: "ks1", cat: "kitab", type: "sem1", name: { en: "First Semester Examination", ml: "ഫസ്റ്റ് സെമസ്റ്റർ എക്സാമിനേഷൻ" }, max: 100, date: "2026-10-05", end: "2026-10-10", year: "2026-27" },
  { id: "km1", cat: "kitab", type: "monthly", name: { en: "Monthly Examination — November", ml: "മന്ത്ലി എക്സാമിനേഷൻ — നവംബർ" }, max: 50, date: "2026-11-20", year: "2026-27" },
  { id: "ks2", cat: "kitab", type: "sem2", name: { en: "Second Semester Examination", ml: "സെക്കൻഡ് സെമസ്റ്റർ എക്സാമിനേഷൻ" }, max: 100, date: "2027-02-15", end: "2027-02-20", year: "2026-27" },
  // School exams — main
  { id: "t1", cat: "school", type: "onam", name: { en: "Onam Examination", ml: "ഓണം എക്സാമിനേഷൻ" }, max: 100, date: "2026-08-20", year: "2026-27" },
  { id: "t2", cat: "school", type: "christmas", name: { en: "Christmas Examination", ml: "ക്രിസ്മസ് എക്സാമിനേഷൻ" }, max: 100, date: "2026-12-14", end: "2026-12-22", year: "2026-27" },
  { id: "an", cat: "school", type: "annual", name: { en: "Annual Examination", ml: "ആനുവൽ എക്സാമിനേഷൻ" }, max: 100, date: "2027-03-02", end: "2027-03-12", year: "2026-27" },
  // School exams — other (unit)
  { id: "ut1", cat: "school", type: "unit", name: { en: "Unit Test 1", ml: "യൂണിറ്റ് ടെസ്റ്റ് 1" }, max: 50, date: "2026-07-15", year: "2026-27" },
  { id: "ut2", cat: "school", type: "unit", name: { en: "Unit Test 2", ml: "യൂണിറ്റ് ടെസ്റ്റ് 2" }, max: 50, date: "2026-10-28", year: "2026-27" },
  { id: "ut3", cat: "school", type: "unit", name: { en: "Unit Test 3", ml: "യൂണിറ്റ് ടെസ്റ്റ് 3" }, max: 50, date: "2027-01-28", year: "2026-27" },
];
export const DEFAULT_PERIODS = [
  { start: "09:30", end: "10:15" }, { start: "10:15", end: "11:00" }, { start: "11:15", end: "12:00" },
  { start: "12:00", end: "12:45" }, { start: "13:45", end: "14:30" }, { start: "14:30", end: "15:15" },
];

// Subjects for each period of a class on a date: from the class timetable (Timetable page).
// Classes with no timetable yet fall back to a simple rotation of the subject list.
export function timetable(cls, dateStr) {
  const wd = parseD(dateStr).getDay();
  if (wd === HOLIDAY_WD) return null; // Friday: weekly holiday (Sunday is a working day)
  const n = periodCount(cls);
  const rows = timetableFor(cls);
  if (rows.length) return Array.from({ length: n }, (_, i) => rows.find((r) => r.wd === wd && r.p === i + 1)?.sub || null);
  const subs = subjects();
  if (!subs.length) return null;
  const off = [...String(cls)].reduce((a, ch) => a + ch.charCodeAt(0), 0) * 5 + wd;
  return Array.from({ length: n }, (_, i) => subs[(i + off) % subs.length]);
}

// Academic year used for "overall" ranking
export const YEAR_START = '2026-06-01';
export const YEAR_END = '2027-05-31'; // academic year: 1 June – 31 May

// Default point activities (admins/teachers can add, edit or delete them in the app).
export const DEFAULT_POINT_CATS = [
  { id: "sunnah", title: { en: "Sunnah prayer", ml: "സുന്നത്ത് നമസ്കാരം" }, group: "Ibadah", points: 5 },
  { id: "duha", title: { en: "Duha prayer", ml: "ളുഹാ നമസ്കാരം" }, group: "Ibadah", points: 5 },
  { id: "quran", title: { en: "Quran recitation", ml: "ഖുർആൻ പാരായണം" }, group: "Ibadah", points: 5 },
  { id: "parents", title: { en: "Helped parents", ml: "മാതാപിതാക്കളെ സഹായിച്ചു" }, group: "Good Deeds", points: 10 },
  { id: "sick", title: { en: "Visited the sick", ml: "രോഗിയെ സന്ദർശിച്ചു" }, group: "Good Deeds", points: 10 },
  { id: "org", title: { en: "Organizational work", ml: "സംഘടനാ പ്രവർത്തനം" }, group: "Social", points: 10 },
  { id: "activity", title: { en: "Great activity", ml: "മികച്ച ആക്ടിവിറ്റി" }, group: "Academic", points: 5 },
  { id: "homework", title: { en: "Homework done", ml: "ഹോംവർക്ക് ചെയ്തു" }, group: "Academic", points: 5 },
  { id: "achieve", title: { en: "Special achievement", ml: "പ്രത്യേക നേട്ടം" }, group: "Academic", points: 10 },
  { id: "disturb", title: { en: "Disturbed the class", ml: "ക്ലാസിൽ പ്രശ്നമുണ്ടാക്കി" }, group: "Discipline", points: -5 },
  { id: "discipline", title: { en: "Discipline issue", ml: "അച്ചടക്ക ലംഘനം" }, group: "Discipline", points: -10 },
  { id: "no_hw", title: { en: "Homework not done", ml: "ഹോംവർക്ക് ചെയ്തില്ല" }, group: "Discipline", points: -3 },
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

DEFAULT_SETTINGS.periods = DEFAULT_PERIODS;
DEFAULT_SETTINGS.class_periods = {};
DEFAULT_SETTINGS.fest_live = false;   // SPARENZA live scoreboard visible to parents, students & public
DEFAULT_SETTINGS.fest_edition = null; // fest edition shown (newest when not set) // { classId: [{ start, end }, …] } — classes with their own timings
