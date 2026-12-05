import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Card, H, SBadge } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { PTIMES, timetable } from '../../data/constants.js';
import { TODAY, pad, parseD } from '../../lib/utils.js';
import { dayStat } from '../../store/selectors.js';

export function AttCalendar({ sid }) {
  const { state, D, t, lang } = useApp();
  const f = useFmt();
  const s = D.byId[sid];
  const [ym, setYm] = useState(TODAY.slice(0, 7));
  const [sel, setSel] = useState(TODAY);
  const [y, m] = ym.split("-").map(Number);
  const start = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const dim = new Date(y, m, 0).getDate();
  const cells = [...Array(start).fill(null), ...Array.from({ length: dim }, (_, i) => `${ym}-${pad(i + 1)}`)];
  const shift = (k) => {
    const d = new Date(y, m - 1 + k, 1);
    setYm(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };
  const minYm = (D.days[0] || TODAY).slice(0, 7);
  let mp = 0, mt = 0;
  cells.forEach((d) => {
    if (!d) return;
    dayStat(state, sid, s.cls, d).forEach((v) => {
      if (v) {
        mt++;
        if (v !== "A") mp++;
      }
    });
  });
  const wk = lang === "ml" ? ["തി", "ചൊ", "ബു", "വ്യാ", "വെ", "ശ", "ഞാ"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const cl = (v) => v === "P" ? "bg-emerald-500" : v === "A" ? "bg-rose-500" : v === "L" ? "bg-amber-400" : "bg-slate-200";
  const st = dayStat(state, sid, s.cls, sel);
  const tt = timetable(s.cls, sel);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
      <Card c="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <button onClick={() => shift(-1)} disabled={ym <= minYm} className="w-11 h-11 grid place-items-center rounded-xl ring-1 ring-slate-200 disabled:opacity-30" aria-label="previous">
            <Icon n="chevL" />
          </button>
          <div className="text-center">
            <div className="font-bold text-navy-900">
              {new Date(y, m - 1, 1).toLocaleDateString(lang === "ml" ? "ml-IN" : "en-IN", { month: "long", year: "numeric" })}
            </div>
            <div className="text-xs text-slate-500">{t("periods_att")}: {mp}/{mt}</div>
          </div>
          <button onClick={() => shift(1)} disabled={ym >= TODAY.slice(0, 7)} className="w-11 h-11 grid place-items-center rounded-xl ring-1 ring-slate-200 disabled:opacity-30" aria-label="next">
            <Icon n="chevR" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
          {wk.map((w) => (<div key={w} className="text-[11px] font-semibold text-slate-500 pb-1">{w}</div>))}
          {cells.map((d, i) => {
              if (!d) return (<div key={"e" + i} />);
              const ss = dayStat(state, sid, s.cls, d);
              const sun = parseD(d).getDay() === 0;
              const fut = d > TODAY;
              return (
                <button key={d} disabled={sun || fut} onClick={() => setSel(d)} className={"rounded-lg sm:rounded-xl p-1 sm:p-1.5 min-h-[52px] sm:min-h-[64px] flex flex-col items-center gap-1 ring-1 ring-inset transition " + (sel === d ? "ring-2 ring-navy-600 bg-navy-50" : "ring-slate-100 hover:bg-slate-50") + (sun || fut ? " opacity-40" : "")}>
                  <span className={"text-xs sm:text-sm font-semibold " + (d === TODAY ? "text-navy-700" : "text-slate-700")}>
                    {+d.slice(8)}
                  </span>
                  {!sun && !fut && (
                      <span className="grid grid-cols-3 gap-[2px] sm:gap-[3px]">
                        {ss.map((v, j) => (<i key={j} className={"block w-[6px] h-[6px] sm:w-2 sm:h-2 rounded-[2px] " + cl(v)} />))}
                      </span>
                    )}
                </button>
              );
            })}
        </div>
        <div className="flex flex-wrap gap-3 mt-4 text-xs text-slate-600">
          {[["P", t("present")], ["L", t("late")], ["A", t("absent")], [null, t("not_marked")]].map(([k, l]) => (
              <span key={l} className="inline-flex items-center gap-1.5">
                <i className={"w-2.5 h-2.5 rounded-sm " + cl(k)} />
                {l}
              </span>
            ))}
        </div>
      </Card>
      <Card c="p-5 lg:sticky lg:top-24">
        <H>{f.d(sel, { weekday: "long", day: "numeric", month: "long" })}</H>
        {!tt ? (<div className="text-sm text-slate-500">{t("sunday")}</div>) : (
            <ul className="space-y-2">
              {st.map((v, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                    <span className="w-9 h-9 rounded-lg bg-white ring-1 ring-slate-200 grid place-items-center text-xs font-bold text-navy-700">P{i + 1}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold">{t("sub_" + tt[i])}</span>
                      <span className="block text-xs text-slate-500">{PTIMES[i]}</span>
                    </span>
                    {v ? (<SBadge st={v} />) : (<Badge>{t("not_marked")}</Badge>)}
                  </li>
                ))}
            </ul>
          )}
      </Card>
    </div>
  );
}
