// WhatsApp message texts (absence alert, fee reminder) in the active language.
import { money } from './utils.js';
import { findClass } from './school.js';

const clsName = (s, lang) => findClass(s.cls)?.name?.[lang] || (lang === "ml" ? `ക്ലാസ് ${s.cls}` : `Class ${s.cls}`);

export function absMsg(lang, s, d, ps, f) {
  const n = typeof s.name === "object" ? s.name[lang] : s.name;
  return lang === "ml"
    ? `അസ്സലാമു അലൈക്കും. ${n} (${clsName(s, lang)}) ${f.d(d)} ${ps.includes(0) ? "" : "പീരിയഡ് " + ps.join(", ") + " "}ഹാജരായിട്ടില്ല. — മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി`
    : `Assalamu alaikum. ${n} (${clsName(s, lang)}) was absent on ${f.d(d)}${ps.includes(0) ? "" : " for period(s) " + ps.join(", ")}. — Manarul Huda IFORD Brainery`;
}

// Fee reminder for the Academic Fee and/or the SPARENZA Fest Fund (whatever has a balance)
export function feeMsg(lang, s, fees) {
  const n = typeof s.name === "object" ? s.name[lang] : s.name;
  const ml = lang === "ml";
  const parts = [["academic", ml ? "അക്കാദമിക് ഫീസ്" : "Academic Fee"], ["fund", ml ? "സ്പരൻസ ഫെസ്റ്റ് ഫണ്ട്" : "SPARENZA Fest Fund"]]
    .filter(([k]) => fees[k] && (fees[k].dueNow || fees[k].balance))
    .map(([k, label]) => `${label} ${money(fees[k].dueNow || fees[k].balance)}`);
  return ml
    ? `അസ്സലാമു അലൈക്കും. ഫീസ് റിമൈൻഡർ: ${n} (${clsName(s, lang)}) — ${parts.join(", ")} അടയ്ക്കാനുണ്ട്. ദയവായി എത്രയും വേഗം അടയ്ക്കുക. — മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി`
    : `Assalamu alaikum. Fee reminder: ${n} (${clsName(s, lang)}) has ${parts.join(", ")} to pay. Kindly pay at the earliest. — Manarul Huda IFORD Brainery`;
}
