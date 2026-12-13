// Demo data generator: 57 students (classes 7 & 9), ~40 school days of period-wise attendance,
// exam marks, fees, remarks, homework/notices, 2027 applicants.
// Used by demo mode and by scripts/seed.mjs. Deterministic: same data on every run.
import { CURM, DEFAULT_CLASSES, DEFAULT_EXAMS, DEFAULT_PERIODS, DEFAULT_POINT_CATS, DEFAULT_SETTINGS, FEE_MONTHS, SUBJ } from './constants.js';
import { setSchool } from '../lib/school.js';
import { attendanceNotif, feePayNotif, pointNotif, remarkNotif } from '../store/notify.js';
import { TODAY, addDays, clamp, ds, pad, parseD, rng, uid } from '../lib/utils.js';

export const GIVEN = [["Muhammed Shamil", "മുഹമ്മദ് ഷാമിൽ"], ["Ahmed Rayan", "അഹമ്മദ് റയാൻ"], ["Fathima Nidha", "ഫാത്തിമ നിദ"], ["Aysha Hiba", "ആയിഷ ഹിബ"], ["Muhammed Adil", "മുഹമ്മദ് ആദിൽ"], ["Hana Fathima", "ഹന ഫാത്തിമ"], ["Mohammed Sinan", "മുഹമ്മദ് സിനാൻ"], ["Rinsha Sherin", "റിൻഷ ഷെറിൻ"], ["Abdul Basith", "അബ്ദുൽ ബാസിത്"], ["Nafeesa Riya", "നഫീസ റിയ"], ["Muhammed Nihal", "മുഹമ്മദ് നിഹാൽ"], ["Shahana Thasni", "ഷഹന തസ്നി"], ["Ameen Ahsan", "അമീൻ അഹ്സൻ"], ["Minha Fathima", "മിൻഹ ഫാത്തിമ"], ["Muhammed Faiz", "മുഹമ്മദ് ഫായിസ്"], ["Safa Mariyam", "സഫ മറിയം"], ["Irfan Ali", "ഇർഫാൻ അലി"], ["Lubna Sherin", "ലുബ്ന ഷെറിൻ"], ["Muhammed Hashim", "മുഹമ്മദ് ഹാഷിം"], ["Nashwa Nasrin", "നശ്‌വ നസ്രിൻ"], ["Afnan Rahman", "അഫ്നാൻ റഹ്മാൻ"], ["Fidha Fathima", "ഫിദ ഫാത്തിമ"], ["Zayan Muhammed", "സയാൻ മുഹമ്മദ്"], ["Amna Shirin", "ആമ്ന ഷിറിൻ"], ["Muhammed Rashid", "മുഹമ്മദ് റാഷിദ്"], ["Hiba Nasreen", "ഹിബ നസ്രീൻ"], ["Anas Ahmed", "അനസ് അഹമ്മദ്"], ["Sana Fathima", "സന ഫാത്തിമ"], ["Yaseen Arafath", "യാസീൻ അറഫാത്ത്"], ["Diya Mehrin", "ദിയ മെഹ്റിൻ"]];

export const INIT = [["K", "കെ"], ["P", "പി"], ["T", "ടി"], ["M", "എം"], ["V", "വി"], ["C", "സി"], ["A", "എ"], ["N", "എൻ"]];

export const FATH = [["Abdul Rahman", "അബ്ദുൽ റഹ്മാൻ"], ["Muhammed Ali", "മുഹമ്മദ് അലി"], ["Abdul Majeed", "അബ്ദുൽ മജീദ്"], ["Ashraf", "അഷ്റഫ്"], ["Shamsudheen", "ഷംസുദ്ദീൻ"], ["Basheer", "ബഷീർ"], ["Hamza", "ഹംസ"], ["Musthafa", "മുസ്തഫ"], ["Abdul Salam", "അബ്ദുൽ സലാം"], ["Usman", "ഉസ്മാൻ"], ["Jaleel", "ജലീൽ"], ["Noushad", "നൗഷാദ്"], ["Siddique", "സിദ്ദീഖ്"], ["Kabeer", "കബീർ"], ["Haris", "ഹാരിസ്"]];

export const MOTH = [["Sajna", "സജ്ന"], ["Ramla", "റംല"], ["Shabna", "ഷബ്ന"], ["Jaseela", "ജസീല"], ["Fousiya", "ഫൗസിയ"], ["Sameera", "സമീറ"], ["Raseena", "റസീന"], ["Haseena", "ഹസീന"], ["Suhara", "സുഹറ"], ["Najma", "നജ്മ"]];

export const PLACE = [["Kottakkal", "കോട്ടക്കൽ"], ["Tirur", "തിരൂർ"], ["Valanchery", "വളാഞ്ചേരി"], ["Edappal", "എടപ്പാൾ"], ["Ponnani", "പൊന്നാനി"], ["Kuttippuram", "കുറ്റിപ്പുറം"], ["Tanur", "താനൂർ"], ["Parappanangadi", "പരപ്പനങ്ങാടി"]];

export const BLOOD = ["O+", "B+", "A+", "AB+", "O+", "B+", "A-", "O-"];

export const REM = [
  { en: "Very attentive in class; Arabic recitation has improved a lot.", ml: "ക്ലാസിൽ നല്ല ശ്രദ്ധ; അറബി പാരായണം ഏറെ മെച്ചപ്പെട്ടു." },
  { en: "Needs more practice with Mathematics word problems.", ml: "ഗണിതത്തിലെ പ്രശ്നങ്ങളിൽ കൂടുതൽ പരിശീലനം ആവശ്യമാണ്." },
  { en: "Submits homework on time. Keep it up!", ml: "ഹോംവർക്കുകൾ കൃത്യസമയത്ത് സമർപ്പിക്കുന്നു. അഭിനന്ദനങ്ങൾ!" },
  { en: "Often late for the first period — please help with mornings.", ml: "ഒന്നാം പീരിയഡിൽ പലപ്പോഴും വൈകുന്നു — രാവിലെ ശ്രദ്ധിക്കുമല്ലോ." },
  { en: "Showed good leadership during the science exhibition.", ml: "ശാസ്ത്രമേളയിൽ മികച്ച നേതൃപാടവം കാണിച്ചു." },
  { en: "Handwriting in Malayalam needs care.", ml: "മലയാളം കയ്യക്ഷരം കൂടുതൽ ശ്രദ്ധിക്കണം." }
];

export const TEACH = [{ en: "Rasheed Master", ml: "റഷീദ് മാസ്റ്റർ" }, { en: "Sajna Teacher", ml: "സജ്ന ടീച്ചർ" }, { en: "Faisal Master", ml: "ഫൈസൽ മാസ്റ്റർ" }];

import { makeFest } from './festSample.js';

export function makeSeed() {
  const r = rng(20262027);
  let students = [];
  for (let i = 0; i < 57; i++) {
    const cls = i < 28 ? "7" : "9";
    const g = GIVEN[i * 7 % 30], ini = INIT[i % 8], f = FATH[(i * 5 + 3) % 15], m = MOTH[(i * 3 + 1) % 10], pl = PLACE[i * 3 % 8];
    const ph = String(98461e5 + i * 7919), ph2 = String(97472e5 + i * 6113);
    const by = cls === "7" ? 2014 : 2012;
    students.push({
      id: "s" + i,
      cls,
      name: { en: `${g[0]} ${ini[0]}`, ml: `${g[1]} ${ini[1]}` },
      dob: `${by - (i % 5 === 0 ? 1 : 0)}-${pad(i * 5 % 12 + 1)}-${pad(i * 11 % 27 + 1)}`,
      blood: BLOOD[i % 8],
      address: { en: `House No. ${12 + i * 3}, near Juma Masjid, ${pl[0]}, Malappuram`, ml: `വീട്ടു നമ്പർ ${12 + i * 3}, ജുമാ മസ്ജിദിന് സമീപം, ${pl[1]}, മലപ്പുറം` },
      father: { en: f[0], ml: f[1] },
      mother: { en: m[0], ml: m[1] },
      phone: `+91 ${ph.slice(0, 5)} ${ph.slice(5)}`,
      emergency: { name: { en: `${m[0]} (mother)`, ml: `${m[1]} (മാതാവ്)` }, phone: `+91 ${ph2.slice(0, 5)} ${ph2.slice(5)}` },
      photo: null,
      history: cls === "7" ? [{ year: "2025–26", cls: "6", note: i % 3 ? { en: "Promoted", ml: "ക്ലാസ് കയറ്റം" } : { en: "Promoted with distinction", ml: "ഉന്നത വിജയത്തോടെ ക്ലാസ് കയറ്റം" } }, { year: "2024–25", cls: "5", note: { en: "Joined IFORD Brainery", ml: "ഐഫോഡ് ബ്രൈനറിയിൽ ചേർന്നു" } }] : [{ year: "2025–26", cls: "8", note: i % 4 ? { en: "Promoted", ml: "ക്ലാസ് കയറ്റം" } : { en: "Promoted with distinction", ml: "ഉന്നത വിജയത്തോടെ ക്ലാസ് കയറ്റം" } }, { year: "2024–25", cls: "7", note: { en: "Promoted", ml: "ക്ലാസ് കയറ്റം" } }, { year: "2023–24", cls: "6", note: { en: "Joined IFORD Brainery", ml: "ഐഫോഡ് ബ്രൈനറിയിൽ ചേർന്നു" } }]
    });
  }
  ["7", "9"].forEach((c) => students.filter((s) => s.cls === c).sort((a, b) => a.name.en.localeCompare(b.name.en)).forEach((s, j) => s.roll = j + 1));
  // admission no., contacts, structured address, previous school, private notes (demo values)
  const HOUSES = ["Puthenveettil", "Kunnath", "Parambil", "Valiyakath", "Thottathil", "Melethil", "Kizhakkethil", "Padinjarethil", "Cheruvalappil", "Manakkal"];
  const PIN = { Kottakkal: "676503", Tirur: "676101", Valanchery: "676552", Edappal: "679576", Ponnani: "679577", Kuttippuram: "679571", Tanur: "676302", Parappanangadi: "676303" };
  const OCC = [{ en: "Business", ml: "ബിസിനസ്" }, { en: "Working in Saudi Arabia", ml: "സൗദി അറേബ്യയിൽ ജോലി" }, { en: "Teacher", ml: "അധ്യാപകൻ" }, { en: "Driver", ml: "ഡ്രൈവർ" }, { en: "Farmer", ml: "കർഷകൻ" }, { en: "Government employee", ml: "സർക്കാർ ജീവനക്കാരൻ" }, { en: "Shop owner", ml: "കടയുടമ" }, { en: "Working in UAE", ml: "യുഎഇയിൽ ജോലി" }];
  const PREV = ["GUPS Kottakkal", "AMLPS Tirur", "AUPS Valanchery", "GMUPS Tanur", "Darul Uloom Madrasa, Edappal", "MES School Ponnani"];
  const priv = {};
  students.forEach((st, i) => {
    const pl = PLACE[i * 3 % 8];
    const joined = st.cls === "7" ? 2024 : 2023;
    st.adm_no = `MH/${joined}/${String(101 + i).padStart(3, "0")}`;
    st.whatsapp = i % 6 === 2 ? `+91 ${String(9895300000 + i * 4111).slice(0, 5)} ${String(9895300000 + i * 4111).slice(5)}` : st.phone;
    st.guardian = i % 9 === 4 ? { en: `${FATH[(i + 3) % 15][0]} (uncle)`, ml: `${FATH[(i + 3) % 15][1]} (അമ്മാവൻ)` } : null;
    st.occupation = OCC[i % OCC.length];
    st.addr = { house: HOUSES[i % HOUSES.length] + " House", place: pl[0], post: pl[0], district: "Malappuram", pin: PIN[pl[0]] };
    st.prev_school = PREV[i % PREV.length];
    st.aadhaar_last4 = null;
    if (i % 11 === 3) priv[st.id] = { aadhaar: "", medical: ["Mild asthma — keeps an inhaler in the school bag.", "Allergic to peanuts.", "Wears spectacles; sits in the front row.", "Recovering from a fractured wrist — no PE until January."][i % 4] };
  });
  const abil = {}, low = {}, bias = {};
  students.forEach((s, i) => {
    abil[s.id] = 0.5 + r() * 0.45;
    low[s.id] = i % 13 === 5;
    bias[s.id] = {};
    SUBJ.forEach((k) => bias[s.id][k] = (r() - 0.5) * 0.26);
  });
  const attendance = {};
  const days = [];
  const d = parseD(TODAY);
  while (days.length < 40) {
    if (d.getDay() !== 5) days.unshift(ds(d)); // Friday = weekly holiday
    d.setDate(d.getDate() - 1);
  }
  days.forEach((day) => ["7", "9"].forEach((c) => {
    const cs = students.filter((s) => s.cls === c);
    const dayAbs = {};
    cs.forEach((s) => dayAbs[s.id] = r() < (low[s.id] ? 0.14 : 0.03));
    // the most recent 15 school days use daily marking (period 0: P / A / E-leave); older days are period-wise
    if (days.indexOf(day) >= days.length - 15) {
      const rec = {};
      cs.forEach((s) => { rec[s.id] = dayAbs[s.id] ? (r() < 0.4 ? "E" : "A") : "P"; });
      attendance[`${day}|${c}|0`] = rec;
      return;
    }
    for (let p = 1; p <= 6; p++) {
      if (day === TODAY && p > 3) continue;
      const rec = {};
      cs.forEach((s) => {
        rec[s.id] = dayAbs[s.id] ? "A" : p === 1 && r() < (low[s.id] ? 0.15 : 0.04) ? "L" : r() < 0.012 ? "A" : "P";
      });
      attendance[`${day}|${c}|${p}`] = rec;
    }
  }));
  const marks = {};
  // exams with subjects & max marks set up for classes 7 and 9 (class 6 has none yet)
  // school exams (same order & random sequence as before), then kitab exams with their own subjects
  const KSUBJ = ["fiq", "aqd", "akh", "taj", "tha"];
  const subsOf = (e) => (e.cat === "kitab" ? KSUBJ : SUBJ);
  const byD = (a, b) => a.date.localeCompare(b.date);
  const ordered = [...DEFAULT_EXAMS.filter((e) => e.cat !== "kitab").sort(byD), ...DEFAULT_EXAMS.filter((e) => e.cat === "kitab").sort(byD)];
  const exams = ordered.map((e, i) => ({ ...e, sort: i, subjects: Object.fromEntries(["7", "9"].map((c) => [c, subsOf(e).map((sub) => ({ sub, max: e.max }))])) }));
  const rk = rng(77);
  const kb = {};
  students.forEach((s) => { kb[s.id] = {}; KSUBJ.forEach((k) => (kb[s.id][k] = (rk() - 0.5) * 0.26)); });
  exams.filter((e) => e.date <= TODAY).forEach((e) => {
    marks[e.id] = {};
    const kit = e.cat === "kitab";
    students.forEach((s) => {
      const o = {};
      if (kit) KSUBJ.forEach((k) => o[k] = Math.round(e.max * clamp(abil[s.id] + 0.04 + kb[s.id][k] + (rk() - 0.5) * 0.14, 0.22, 1)));
      else SUBJ.forEach((k) => o[k] = Math.round(e.max * clamp(abil[s.id] + bias[s.id][k] + (r() - 0.5) * 0.14, 0.22, 1)));
      marks[e.id][s.id] = o;
    });
  });
  // Academic Fee & SPARENZA Fest Fund (₹5,000 each by default): installments of any amount.
  // A few students pay the Academic Fee monthly, one has a reduced target, one paid a little extra.
  const rf = rng(91);
  const payments = []; // old monthly-category payments (none in the demo since upgrade 013)
  const feePays = [];
  const feeTargets = {};
  let seq = 0;
  const ci = FEE_MONTHS.indexOf(CURM);
  const pay = (kind, sid, amount, date, mode, remarks = null) => {
    seq++;
    feePays.push({ id: 'fp' + kind[0] + seq, kind, sid, amount, date, mode, remarks, no: `MH/26-27/${String(seq).padStart(4, "0")}`, year: "2026-27", by: TEACH[seq % 3] });
  };
  students.forEach((s, i) => {
    const x = rf();
    const mode = ["cash", "upi", "bank"][i % 3];
    if (i % 7 === 3) { // monthly plan: ₹500 a month, up to last month or this month
      feeTargets[`academic|${s.id}`] = { amount: null, plan: "monthly" };
      const upto = x < 0.6 ? ci : ci - 2;
      for (let m = 0; m <= upto; m++) pay("academic", s.id, 500, FEE_MONTHS[m] + "-0" + (2 + (m % 6)), mode, null);
    } else if (i % 11 === 5) { // reduced target (sibling concession)
      feeTargets[`academic|${s.id}`] = { amount: 3000, plan: null };
      pay("academic", s.id, 3000, "2026-06-1" + (i % 9), mode, "Sibling concession");
    } else if (x < 0.4) pay("academic", s.id, 5000, "2026-06-0" + (1 + (i % 8)), mode, "Full year");
    else if (x < 0.75) { pay("academic", s.id, 2500, "2026-06-1" + (i % 9), mode); if (x < 0.6) pay("academic", s.id, 1500, "2026-10-0" + (1 + (i % 8)), "cash"); }
    else if (x < 0.9) pay("academic", s.id, 1000, "2026-07-0" + (1 + (i % 8)), "cash");
    const y = rf();
    if (y < 0.45 || i % 13 === 2) pay("fund", s.id, i % 13 === 2 ? 5500 : 5000, "2026-11-0" + (1 + (i % 8)), mode, i % 13 === 2 ? "Extra for prizes" : null);
    else if (y < 0.8) { pay("fund", s.id, 2000, "2026-10-2" + (i % 8), "cash"); if (y < 0.6) pay("fund", s.id, 1000, "2026-11-2" + (i % 8), "upi"); }
  });
  const remarks = [];
  students.forEach((s, i) => {
    const n = 1 + i % 2;
    for (let k = 0; k < n; k++) {
      const ri = (i * 3 + k * 2) % REM.length;
      remarks.push({ id: uid(), sid: s.id, by: TEACH[(i + k) % 3], date: addDays(TODAY, -(3 + (i * 7 + k * 11) % 40)), text: REM[low[s.id] && k === 0 ? 3 : ri] });
    }
  });
  const posts = [
    { id: uid(), type: "notice", cls: "all", pinned: true, title: { en: "Second Term exams begin 14 December", ml: "രണ്ടാം പാദവാർഷിക പരീക്ഷ ഡിസംബർ 14-ന് ആരംഭിക്കും" }, body: { en: "The exam timetable is on the notice board. Exams end on 22 December.", ml: "പരീക്ഷാ ടൈംടേബിൾ നോട്ടീസ് ബോർഡിൽ ഉണ്ട്. ഡിസംബർ 22-ന് പരീക്ഷ അവസാനിക്കും." }, date: addDays(TODAY, -1) },
    { id: uid(), type: "homework", cls: "7", sub: "mat", title: { en: "Exercise 4.2 — fractions (Q1–10)", ml: "അഭ്യാസം 4.2 — ഭിന്നസംഖ്യകൾ (ചോ. 1–10)" }, body: { en: "Show all working in the notebook.", ml: "എല്ലാ ഘട്ടങ്ങളും നോട്ട്ബുക്കിൽ എഴുതുക." }, date: TODAY, due: addDays(TODAY, 2) },
    { id: uid(), type: "homework", cls: "9", sub: "sci", title: { en: "Write a note on Newton’s laws of motion", ml: "ന്യൂട്ടന്റെ ചലന നിയമങ്ങളെക്കുറിച്ച് കുറിപ്പ് എഴുതുക" }, body: { en: "One page, with an everyday example for each law.", ml: "ഒരു പേജ്; ഓരോ നിയമത്തിനും ഒരു ദൈനംദിന ഉദാഹരണം." }, date: TODAY, due: addDays(TODAY, 3) },
    { id: uid(), type: "homework", cls: "7", sub: "ara", title: { en: "Memorise the vocabulary of lesson 6", ml: "പാഠം 6-ലെ പദങ്ങൾ മനഃപാഠമാക്കുക" }, body: { en: "Oral test on Tuesday.", ml: "ചൊവ്വാഴ്ച വാചിക പരീക്ഷ." }, date: addDays(TODAY, -1), due: addDays(TODAY, 3) },
    { id: uid(), type: "homework", cls: "9", sub: "eng", title: { en: "Essay: The book I love (200 words)", ml: "ഉപന്യാസം: എനിക്കിഷ്ടപ്പെട്ട പുസ്തകം (200 വാക്കുകൾ)" }, body: { en: "", ml: "" }, date: addDays(TODAY, -2), due: addDays(TODAY, 1) },
    { id: uid(), type: "material", cls: "9", sub: "mat", link: "https://example.com/class9/quadratic-revision.pdf", title: { en: "Quadratic equations — revision sheet", ml: "ദ്വിമാന സമവാക്യങ്ങൾ — റിവിഷൻ ഷീറ്റ്" }, body: { en: "Collect the printed sheet from the office.", ml: "പ്രിന്റ് ചെയ്ത ഷീറ്റ് ഓഫീസിൽ നിന്ന് വാങ്ങുക." }, date: addDays(TODAY, -2) },
    { id: uid(), type: "material", cls: "7", sub: "ara", link: "https://example.com/class7/arabic-lesson-6-words.pdf", title: { en: "Arabic lesson 6 — word list", ml: "അറബിക് പാഠം 6 — പദങ്ങളുടെ ലിസ്റ്റ്" }, body: { en: "Revise these words before Friday’s class.", ml: "വെള്ളിയാഴ്ചത്തെ ക്ലാസിന് മുമ്പ് ഈ പദങ്ങൾ പഠിക്കുക." }, date: addDays(TODAY, -1) },
    { id: uid(), type: "notice", cls: "all", title: { en: "Parent–teacher meeting, Saturday 12 December, 10 am", ml: "രക്ഷാകർതൃ–അധ്യാപക യോഗം ഡിസംബർ 12 ശനി, രാവിലെ 10" }, body: { en: "All parents are requested to attend.", ml: "എല്ലാ രക്ഷിതാക്കളും പങ്കെടുക്കണമെന്ന് അഭ്യർത്ഥിക്കുന്നു." }, date: addDays(TODAY, -3) },
    { id: uid(), type: "notice", cls: "all", title: { en: "Admissions for the 2027 academic year are open", ml: "2027 അധ്യയന വർഷത്തെ അഡ്മിഷൻ ആരംഭിച്ചു" }, body: { en: "Apply through the app or at the office.", ml: "ആപ്പ് വഴിയോ ഓഫീസിൽ നേരിട്ടോ അപേക്ഷിക്കാം." }, date: addDays(TODAY, -8) }
  ];
  const AP = [["Muhammed Hamdan", "മുഹമ്മദ് ഹംദാൻ", "7", "GUPS Kottakkal", "applied"], ["Fathima Rida", "ഫാത്തിമ റിദ", "7", "AMLPS Tirur", "interview"], ["Abdulla Ziyad", "അബ്ദുല്ല സിയാദ്", "9", "GHSS Edappal", "admitted"], ["Nihla Sherin", "നിഹ്‌ല ഷെറിൻ", "7", "AUPS Valanchery", "waiting"], ["Muhammed Shahid", "മുഹമ്മദ് ഷാഹിദ്", "9", "MES School Ponnani", "interview"], ["Aysha Nourin", "ആയിഷ നൗറിൻ", "7", "GMUPS Tanur", "applied"], ["Rayyan Ali", "റയ്യാൻ അലി", "7", "AUPS Kuttippuram", "applied"], ["Hadi Rahman", "ഹാദി റഹ്മാൻ", "9", "PPMHSS Kottakkal", "waiting"], ["Swaliha Fathima", "സ്വാലിഹ ഫാത്തിമ", "9", "GHSS Tirur", "applied"], ["Muhammed Afrin", "മുഹമ്മദ് അഫ്രിൻ", "7", "AMUPS Parappanangadi", "interview"], ["Ihsan Ahmed", "ഇഹ്‌സാൻ അഹമ്മദ്", "7", "GUPS Edappal", "applied"], ["Nadha Mariyam", "നദ മറിയം", "9", "IUHSS Valanchery", "applied"]];
  const applicants = AP.map((a, i) => ({ id: "a" + i, name: { en: a[0], ml: a[1] }, cls: a[2], prev: a[3], status: a[4], dob: `${a[2] === "7" ? 2015 : 2013}-${pad(i % 12 + 1)}-${pad(i * 2 + 3)}`, parent: FATH[i * 4 % 15][0], phone: `+91 ${90480 + i} ${String(31200 + i * 137).padStart(5, "0")}`, address: PLACE[i % 8][0] + ", Malappuram", date: addDays(TODAY, -(2 + i * 3)), enrolled: null, year: 2027 }));
  [3, 6, 10].forEach((i) => { applicants[i].cls = "6"; });
  // points: a few entries per student over the last ~9 weeks, mostly positive
  const points = [];
  const PC = Object.fromEntries(DEFAULT_POINT_CATS.map((c) => [c.id, c]));
  const PLUS = ['activity', 'homework', 'sunnah', 'duha', 'quran', 'parents', 'sick', 'org'];
  const MINUS = ['disturb', 'discipline', 'no_hw'];
  students.forEach((st, i) => {
    const n = 5 + Math.floor(r() * 9);
    for (let k = 0; k < n; k++) {
      const neg = r() < (low[st.id] ? 0.45 : 0.18);
      const cat = neg ? MINUS[Math.floor(r() * 3)] : (r() < 0.1 ? 'achieve' : PLUS[Math.floor(r() * PLUS.length)]);
      const date = addDays(TODAY, -Math.floor(r() * 62));
      if (parseD(date).getDay() === 5) continue;
      points.push({ id: 'p' + i + '_' + k, sid: st.id, delta: PC[cat].points, cat, title: PC[cat].title, reason: null, date, by: TEACH[(i + k) % 3] });
    }
  });
  points.sort((a, b) => b.date.localeCompare(a.date));

  const classes = DEFAULT_CLASSES.map((c) => ({ ...c }));
  const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  // demo: Class 9 has its own timings (earlier start, later lunch) — Settings → Period times
  settings.class_periods = { 9: [
    { start: "09:15", end: "10:00" }, { start: "10:00", end: "10:45" }, { start: "10:45", end: "11:30" },
    { start: "11:45", end: "12:30" }, { start: "13:15", end: "14:00" }, { start: "14:00", end: "14:45" },
  ] };
  const pointCats = DEFAULT_POINT_CATS.map((c) => ({ ...c }));
  setSchool({ classes, settings, pointCats, exams }); // fee notifications below need the fee categories
  // weekly timetable for classes 7 and 9 (Sat–Thu × 6 periods), rotating the subjects; teachers from the Teachers list
  const TEACHER = { mal: "Sajna Teacher", eng: "Sajna Teacher", ara: "Ustad Faisal", mat: "Rasheed Master", sci: "Rasheed Master", soc: "Sajna Teacher" };
  const timetable = [];
  ["7", "9"].forEach((c, ci) => { for (const wd of [6, 0, 1, 2, 3, 4]) for (let p = 1; p <= DEFAULT_PERIODS.length; p++) {
    const sub = SUBJ[(p - 1 + wd * (ci ? 5 : 1) + ci * 2) % SUBJ.length];
    timetable.push({ cls: c, wd, p, sub, teacher: TEACHER[sub] });
  } });
  settings.fest_live = true; settings.fest_edition = 'fe_2026'; // demo: the fest is on
  const fest = makeFest(students, TODAY);
  let seed = { v: 12, fest, classes, settings, pointCats, exams, timetable, seed: TODAY, students, attendance, marks, payments, feePays, feeTargets, seq, remarks, posts, applicants, done: {}, points, notifications: [], notifRead: {}, private: priv };
  // recent events → parent notifications (as the database triggers would have created them)
  const at = (d) => d + 'T10:00:00';
  const since = addDays(TODAY, -12);
  feePays.filter((p) => p.date >= since).forEach((p) => { seed = feePayNotif(seed, p, at(p.date)); });
  ['7', '9'].forEach((c) => { for (let d = since; d <= TODAY; d = addDays(d, 1)) students.filter((x) => x.cls === c).forEach((x) => { seed = attendanceNotif(seed, x.id, c, d, at(d)); }); });
  remarks.filter((x) => x.date >= since).forEach((x) => { seed = remarkNotif(seed, x, at(x.date)); });
  points.filter((x) => x.date >= since).forEach((x) => { seed = pointNotif(seed, x, at(x.date)); });
  seed.notifications.sort((a, b) => b.at.localeCompare(a.at));
  const readBefore = addDays(TODAY, -4);
  seed.notifications.forEach((n) => { if (n.at < readBefore) seed.notifRead[n.id] = 1; });
  return seed;
}
