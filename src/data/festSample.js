// Demo data for the SPARENZA fest: one edition, 3 teams, Junior/Senior/General categories,
// ~50 programs, every student with a chest number, registrations and results for most programs.
import { DEFAULT_RULES } from '../lib/fest.js';
import { rng } from '../lib/utils.js';

const TEAMS = [
  { id: 'ft_biruni', name: { en: 'Al-Biruni', ml: 'അൽ ബിറൂനി' }, color: '#2a347e', captain: 'Muhammed Adil A' },
  { id: 'ft_sina', name: { en: 'Ibn Sina', ml: 'ഇബ്നു സീന' }, color: '#0f766e', captain: 'Fathima Nidha K' },
  { id: 'ft_khaldun', name: { en: 'Ibn Khaldun', ml: 'ഇബ്നു ഖൽദൂൻ' }, color: '#b45309', captain: 'Ameen Ahsan V' },
];
const CATS = [
  { id: 'fc_jun', name: { en: 'Junior', ml: 'ജൂനിയർ' } },
  { id: 'fc_sen', name: { en: 'Senior', ml: 'സീനിയർ' } },
  { id: 'fc_gen', name: { en: 'General', ml: 'ജനറൽ' } },
];
// [en, ml, stage|off, ind|grp, max per team]
const IND = [
  ['Qira’ath', 'ഖിറാഅത്ത്', 'stage', 'ind', 2], ['Hifz', 'ഹിഫ്ള്', 'stage', 'ind', 2],
  ['Madh Song', 'മദ്ഹ് ഗാനം', 'stage', 'ind', 2], ['Mappilappattu', 'മാപ്പിളപ്പാട്ട്', 'stage', 'ind', 2],
  ['Malayalam Speech', 'മലയാളം പ്രസംഗം', 'stage', 'ind', 1], ['English Speech', 'ഇംഗ്ലീഷ് പ്രസംഗം', 'stage', 'ind', 1],
  ['Arabic Speech', 'അറബി പ്രസംഗം', 'stage', 'ind', 1], ['Story Telling', 'കഥ പറച്ചിൽ', 'stage', 'ind', 1],
  ['Malayalam Essay', 'മലയാളം ഉപന്യാസം', 'off', 'ind', 2], ['English Essay', 'ഇംഗ്ലീഷ് ഉപന്യാസം', 'off', 'ind', 2],
  ['Arabic Calligraphy', 'അറബിക് കാലിഗ്രഫി', 'off', 'ind', 2], ['Pencil Drawing', 'പെൻസിൽ ഡ്രോയിംഗ്', 'off', 'ind', 2],
  ['Water Colour', 'ജലച്ചായം', 'off', 'ind', 2], ['Story Writing', 'കഥാരചന', 'off', 'ind', 2],
  ['Poem Writing', 'കവിതാരചന', 'off', 'ind', 2], ['Spelling Bee', 'സ്പെല്ലിംഗ് ബീ', 'off', 'ind', 1],
];
const GRP_AGE = [
  ['Group Song', 'സംഘഗാനം', 'stage', 'grp', 7], ['Daff Muttu', 'ദഫ് മുട്ട്', 'stage', 'grp', 8],
  ['Arabana Muttu', 'അറബന മുട്ട്', 'stage', 'grp', 8], ['Debate', 'സംവാദം', 'stage', 'grp', 3],
];
const GENERAL = [
  ['Islamic Quiz', 'ഇസ്‌ലാമിക് ക്വിസ്', 'off', 'grp', 3], ['General Quiz', 'ജനറൽ ക്വിസ്', 'off', 'grp', 3],
  ['Mappila Oppana Song', 'ഒപ്പനപ്പാട്ട്', 'stage', 'grp', 8], ['Collage', 'കൊളാഷ്', 'off', 'grp', 4],
  ['Magazine Making', 'മാഗസിൻ നിർമ്മാണം', 'off', 'grp', 5], ['Burda Recitation', 'ബുർദ ആലാപനം', 'stage', 'grp', 6],
];

export function makeFest(students, today) {
  const R = rng(2026);
  const ed = 'fe_2026';
  const fest = {
    editions: [{ id: ed, name: { en: 'SPARENZA 2026', ml: 'സ്പരൻസ 2026' }, year: 2026, start: today, end: null, rules: JSON.parse(JSON.stringify(DEFAULT_RULES)) }],
    teams: TEAMS.map((t, i) => ({ ...t, ed, sort: i })),
    cats: CATS.map((c, i) => ({ ...c, ed, sort: i })),
    programs: [], parts: [], entries: [], results: [],
  };
  let n = 0;
  const add = (l, cat) => l.forEach(([en, ml, stage, kind, max]) => fest.programs.push({ id: `fp${++n}`, ed, name: { en, ml }, cat, stage, kind, max, sort: n }));
  add(IND, 'fc_jun'); add(GRP_AGE, 'fc_jun'); add(IND, 'fc_sen'); add(GRP_AGE, 'fc_sen'); add(GENERAL, 'fc_gen');

  // participants: class 7 → Junior, class 9 → Senior; teams round-robin; chest 101…, 201…, 301…
  const next = { ft_biruni: 101, ft_sina: 201, ft_khaldun: 301 };
  [...students].sort((a, b) => a.cls.localeCompare(b.cls) || a.roll - b.roll).forEach((s, i) => {
    const team = TEAMS[i % 3].id;
    fest.parts.push({ id: 'fpp_' + s.id, ed, chest: String(next[team]++), team, cat: s.cls === '7' ? 'fc_jun' : 'fc_sen', sid: s.id, name: s.name, cls: s.cls });
  });
  fest.parts.push({ id: 'fpp_guest1', ed, chest: '901', team: 'ft_sina', cat: 'fc_gen', sid: null, name: { en: 'Guest — Alumni team', ml: 'അതിഥി — പൂർവ വിദ്യാർത്ഥി' }, cls: null });

  // registrations (up to the max per team) and results for ~70% of programs
  const pick = (l, k) => { const c = [...l]; const o = []; while (c.length && o.length < k) o.push(c.splice(Math.floor(R() * c.length), 1)[0]); return o; };
  let rid = 0;
  fest.programs.forEach((p) => {
    TEAMS.forEach((t) => {
      const pool = fest.parts.filter((x) => x.team === t.id && (p.cat === 'fc_gen' || x.cat === p.cat) && x.sid);
      pick(pool, p.max).forEach((x) => fest.entries.push({ prog: p.id, part: x.id }));
    });
    if (R() > 0.7) return; // still pending
    if (p.kind === 'grp') {
      pick(TEAMS.map((t) => t.id), 3).forEach((team, i) => fest.results.push({ id: `fr${++rid}`, prog: p.id, pos: i + 1, grade: ['A', 'A', 'B'][i], part: null, team }));
    } else {
      const reg = fest.entries.filter((e) => e.prog === p.id).map((e) => fest.parts.find((x) => x.id === e.part));
      pick(reg, Math.min(reg.length, 4)).forEach((x, i) => fest.results.push({ id: `fr${++rid}`, prog: p.id, pos: i < 3 ? i + 1 : null, grade: i < 2 ? 'A' : i < 3 ? 'B' : 'B', part: x.id, team: x.team }));
    }
  });
  return fest;
}
