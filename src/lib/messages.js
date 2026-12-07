// WhatsApp message texts (absence alert, fee reminder) in the active language.
import { money } from './utils.js';
import { findClass, findFeeCat, feeCats } from './school.js';

const clsName = (s, lang) => findClass(s.cls)?.name?.[lang] || (lang === "ml" ? `ക്ലാസ് ${s.cls}` : `Class ${s.cls}`);

export function absMsg(lang, s, d, ps, f) {
  const n = typeof s.name === "object" ? s.name[lang] : s.name;
  return lang === "ml"
    ? `അസ്സലാമു അലൈക്കും. ${n} (${clsName(s, lang)}) ${f.d(d)} ${ps.includes(0) ? "" : "പീരിയഡ് " + ps.join(", ") + " "}ഹാജരായിട്ടില്ല. — മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി`
    : `Assalamu alaikum. ${n} (${clsName(s, lang)}) was absent on ${f.d(d)}${ps.includes(0) ? "" : " for period(s) " + ps.join(", ")}. — Manarul Huda IFORD Brainery`;
}

export function feeMsg(lang, s, fe, f) {
  const n = typeof s.name === "object" ? s.name[lang] : s.name;
  const first = feeCats().find((c) => c.kind === "monthly")?.id;
  const items = fe.dueItems.map((x) => {
    const name = findFeeCat(x.cat)?.name?.[lang] || x.cat;
    return x.m === "once" ? name : x.cat === first ? f.m(x.m) : `${name} ${f.m(x.m)}`;
  }).join(", ");
  return lang === "ml"
    ? `അസ്സലാമു അലൈക്കും. ഫീസ് റിമൈൻഡർ: ${n} (${clsName(s, lang)}) — ${items} ഫീസ് ${money(fe.due)} അടയ്ക്കാനുണ്ട്. ദയവായി എത്രയും വേഗം അടയ്ക്കുക. — മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി`
    : `Assalamu alaikum. Fee reminder: ${n} (${clsName(s, lang)}) has ${money(fe.due)} due for ${items}. Kindly pay at the earliest. — Manarul Huda IFORD Brainery`;
}
