// School settings: subjects, period times, fee months & rates, exam calendar, committee roles.
// Change these to match the institution.
import { TODAY, parseD } from '../lib/utils.js';

export const SUBJ = ["mal", "eng", "ara", "mat", "sci", "soc"];

export const PTIMES = ["9:30", "10:15", "11:15", "12:00", "1:45", "2:30"];

export const FEE_MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"];

export const CURM = TODAY.slice(0, 7) < FEE_MONTHS[0] ? FEE_MONTHS[0] : TODAY.slice(0, 7) > FEE_MONTHS[9] ? FEE_MONTHS[9] : TODAY.slice(0, 7);

export const FEE_RATE = { "7": 1500, "9": 1800 };

export const EXAMS = [
  { id: "ut1", name: { en: "Unit Test 1", ml: "യൂണിറ്റ് ടെസ്റ്റ് 1" }, max: 50, date: "2026-07-15" },
  { id: "t1", name: { en: "First Term Exam", ml: "ഒന്നാം പാദവാർഷിക പരീക്ഷ" }, max: 100, date: "2026-08-20" },
  { id: "ut2", name: { en: "Unit Test 2", ml: "യൂണിറ്റ് ടെസ്റ്റ് 2" }, max: 50, date: "2026-10-28" },
  { id: "t2", name: { en: "Second Term Exam", ml: "രണ്ടാം പാദവാർഷിക പരീക്ഷ" }, max: 100, date: "2026-12-14", end: "2026-12-22" },
  { id: "ut3", name: { en: "Unit Test 3", ml: "യൂണിറ്റ് ടെസ്റ്റ് 3" }, max: 50, date: "2027-01-28" },
  { id: "an", name: { en: "Annual Exam", ml: "വാർഷിക പരീക്ഷ" }, max: 100, date: "2027-03-02", end: "2027-03-12" }
];

export const ROLES = ["chief", "patron", "advisor", "president", "secretary", "treasurer", "principal", "director", "exec"];

export const PATRON_ROLES = ["chief", "patron", "advisor"];

export function timetable(cls, dateStr) {
  const wd = parseD(dateStr).getDay();
  if (wd === 0) return null;
  const off = cls === "7" ? wd : wd * 5 + 2;
  return SUBJ.map((_, i) => SUBJ[(i + off) % 6]);
}

// Academic year used for "overall" ranking
export const YEAR_START = '2026-06-01';
export const YEAR_END = '2027-03-31';

// Student points: quick buttons. d = points (null = teacher types the number).
export const POINT_CATS = [
  { k: 'activity', d: 5, icon: 'star', name: { ml: 'മികച്ച ആക്ടിവിറ്റി', en: 'Great activity' } },
  { k: 'homework', d: 5, icon: 'book', name: { ml: 'ഹോംവർക്ക് ചെയ്തു', en: 'Homework done' } },
  { k: 'achieve', d: 10, icon: 'trophy', name: { ml: 'പ്രത്യേക നേട്ടം', en: 'Special achievement' } },
  { k: 'plus', d: null, sign: 1, icon: 'plus', name: { ml: 'മറ്റുള്ളവ (+)', en: 'Custom (+)' } },
  { k: 'disturb', d: -5, icon: 'alertc', name: { ml: 'ക്ലാസിൽ പ്രശ്നമുണ്ടാക്കി', en: 'Disturbed the class' } },
  { k: 'discipline', d: -10, icon: 'shield', name: { ml: 'അച്ചടക്ക ലംഘനം', en: 'Discipline issue' } },
  { k: 'no_hw', d: -3, icon: 'bookx', name: { ml: 'ഹോംവർക്ക് ചെയ്തില്ല', en: 'Homework not done' } },
  { k: 'minus', d: null, sign: -1, icon: 'minus', name: { ml: 'മറ്റുള്ളവ (−)', en: 'Custom (−)' } },
];
export const POINT_CAT = Object.fromEntries(POINT_CATS.map((c) => [c.k, c]));

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
