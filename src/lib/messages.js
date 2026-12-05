// WhatsApp message texts (absence alert, fee reminder) in the active language.
import { money } from './utils.js';

export function absMsg(lang, s, d, ps, f) {
  const n = typeof s.name === "object" ? s.name[lang] : s.name;
  return lang === "ml" ? `അസ്സലാമു അലൈക്കും. ${n} (ക്ലാസ് ${s.cls}) ഇന്ന് ${f.d(d)} പീരിയഡ് ${ps.join(", ")} ഹാജരായിട്ടില്ല. — മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി` : `Assalamu alaikum. ${n} (Class ${s.cls}) was absent on ${f.d(d)} for period(s) ${ps.join(", ")}. — Manarul Huda IFORD Brainery`;
}

export function feeMsg(lang, s, fe, f) {
  const n = typeof s.name === "object" ? s.name[lang] : s.name;
  const ms = fe.dueMonths.map(f.m).join(", ");
  return lang === "ml" ? `അസ്സലാമു അലൈക്കും. ഫീസ് റിമൈൻഡർ: ${n} (ക്ലാസ് ${s.cls}) — ${ms} മാസങ്ങളിലെ ഫീസ് ${money(fe.due)} അടയ്ക്കാനുണ്ട്. ദയവായി എത്രയും വേഗം അടയ്ക്കുക. — മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി` : `Assalamu alaikum. Fee reminder: ${n} (Class ${s.cls}) has ${money(fe.due)} due for ${ms}. Kindly pay at the earliest. — Manarul Huda IFORD Brainery`;
}
