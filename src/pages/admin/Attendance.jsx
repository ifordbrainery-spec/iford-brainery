import { classIds, classOpts, firstClass } from '../../lib/school.js';
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Avatar, Badge, Btn, Card, Empty, H, Seg, WaBtn } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { PTIMES, timetable } from '../../data/constants.js';
import { absMsg } from '../../lib/messages.js';
import { TODAY } from '../../lib/utils.js';

export function Attendance() {
  const { state, D, dispatch, t, tx, lang, toast } = useApp();
  const f = useFmt();
  const [cls, setCls] = useState(() => firstClass(state.students));
  const [date, setDate] = useState(TODAY);
  const [p, setP] = useState(() => {
    for (let i = 1; i <= 6; i++) if (!state.attendance[`${TODAY}|${firstClass(state.students)}|${i}`]) return i;
    return 1;
  });
  const key = `${date}|${cls}|${p}`;
  const rec = state.attendance[key] || {};
  const studs = state.students.filter((s) => s.cls === cls).sort((a, b) => a.roll - b.roll);
  const tt = timetable(cls, date);
  const c = { P: 0, A: 0, L: 0 };
  studs.forEach((s) => rec[s.id] && c[rec[s.id]]++);
  const unm = studs.length - c.P - c.A - c.L;
  const absent = studs.filter((s) => rec[s.id] === "A");
  const listTxt = `${t("absentees")} — ${t("cls")} ${cls}, ${t("period")} ${p}, ${f.d(date)}
` + absent.map((s) => `${s.roll}. ${tx(s.name)} — ${s.phone}`).join("\n");
  return (
    <div className="space-y-4">
      <Card c="p-4 grid gap-3 md:grid-cols-[auto_auto_1fr] items-end">
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t("cls")}</div>
          <Seg val={cls} on={setCls} opts={classOpts(t)} />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t("date")}</div>
          <input type="date" className="fld" value={date} max={TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t("period")}</div>
          <div className="flex gap-1.5 overflow-x-auto noscroll">
            {[1, 2, 3, 4, 5, 6].map((i) => {
                const done = !!state.attendance[`${date}|${cls}|${i}`];
                return (
                  <button key={i} onClick={() => setP(i)} className={"shrink-0 min-w-[64px] min-h-[44px] rounded-xl px-2 text-sm font-semibold ring-1 ring-inset relative " + (p === i ? "bg-navy-700 text-white ring-navy-700" : "bg-white ring-slate-200 text-slate-700")}>
                    <span className="block leading-tight">P{i}</span>
                    <span className={"block text-[10px] leading-tight " + (p === i ? "text-navy-100" : "text-slate-400")}>
                      {tt ? t("sub_" + tt[i - 1]).slice(0, lang === "ml" ? 5 : 4) : ""}
                    </span>
                    {done && (<i className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500" />)}
                  </button>
                );
              })}
          </div>
        </div>
      </Card>
      {!tt ? (<Card c="p-6 text-center text-slate-500">{t("sunday")}</Card>) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
            <Card c="overflow-hidden">
              <div className="p-4 flex flex-wrap items-center gap-2 justify-between border-b border-slate-100">
                <div className="flex gap-1.5 flex-wrap">
                  <Badge k="green">{t("present")} {c.P}</Badge>
                  <Badge k="yellow">{t("late")} {c.L}</Badge>
                  <Badge k="red">{t("absent")} {c.A}</Badge>
                  {unm > 0 && (<Badge>{t("not_marked")} {unm}</Badge>)}
                </div>
                <Btn kind="ghost" c="!min-h-[38px]" on={() => {
                    dispatch({ type: "ATT_ALL", key, sids: studs.filter((s) => !rec[s.id]).map((s) => s.id), val: "P" });
                    toast(t("saved"));
                  }}>
                  <Icon n="check" s={16} />
                  {t("mark_all")}
                </Btn>
              </div>
              <div className="px-4 py-2 text-xs text-slate-500 bg-slate-50 flex items-center gap-1.5"><Icon n="clock" s={13} />{t("sub_" + tt[p - 1])} · {PTIMES[p - 1]} · {t("auto")}</div>
              <ul className="divide-y divide-slate-100">
                {studs.map((s) => {
                    const v = rec[s.id];
                    return (
                      <li key={s.id} className="px-4 py-2.5 flex items-center gap-3">
                        <span className="w-6 text-xs text-slate-400 tabular-nums">{s.roll}</span>
                        <span className="hidden sm:block"><Avatar name={s.name} photo={s.photo} size={34} /></span>
                        <span className="flex-1 min-w-0 font-medium text-sm truncate">{tx(s.name)}</span>
                        <div className="flex gap-1">
                          {[["P", "present", "bg-emerald-600"], ["L", "late", "bg-amber-500"], ["A", "absent", "bg-rose-600"]].map(([k, l, bg]) => (
                              <button key={k} aria-label={t(l)} title={t(l)} onClick={() => dispatch({ type: "ATT", key, sid: s.id, val: v === k ? null : k })} className={"w-11 h-10 rounded-lg text-sm font-bold transition " + (v === k ? bg + " text-white shadow-sm" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>
                                {lang === "ml" ? { P: "ഹാ", L: "ലേ", A: "ആ" }[k] : k}
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </Card>
            <Card c="p-4 lg:sticky lg:top-24">
              <H right={(<Badge k={absent.length ? "red" : "green"}>{absent.length}</Badge>)}>{t("absentees")}</H>
              {absent.length ? (
                  <>
                    <ul className="space-y-2.5">
                      {absent.map((s) => (
                          <li key={s.id} className="flex items-center gap-2">
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm font-semibold truncate">{tx(s.name)}</span>
                              <span className="block text-xs text-slate-500">{s.phone}</span>
                            </span>
                            <WaBtn small phone={s.whatsapp || s.phone} label={t("wa")} text={absMsg(lang, s, date, [p], f)} />
                          </li>
                        ))}
                    </ul>
                    <button onClick={() => {
                        try {
                          navigator.clipboard.writeText(listTxt).then(() => toast(t("copied")), () => {
                          });
                        } catch (e) {
                        }
                      }} className="mt-4 w-full min-h-[44px] rounded-xl ring-1 ring-slate-200 text-sm font-semibold text-navy-700 hover:bg-slate-50 inline-flex items-center justify-center gap-2">
                      <Icon n="copy" s={15} />
                      {t("wa_all")}
                    </button>
                  </>
                ) : (<Empty />)}
            </Card>
          </div>
        )}
    </div>
  );
}
