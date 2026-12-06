import { examSubjects } from '../../store/selectors.js';
import { subjects } from '../../lib/school.js';
import { classIds, classOpts, firstClass } from '../../lib/school.js';
import { useState } from 'react';
import { Badge, Card, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { EXAMS} from '../../data/constants.js';
import { clamp } from '../../lib/utils.js';
import { examRows, subjAvg } from '../../store/selectors.js';

export function Marks() {
  const { state, dispatch, t, tx, lang } = useApp();
  const [cls, setCls] = useState(() => firstClass(state.students));
  const [ex, setEx] = useState("ut2");
  const e = EXAMS.find((x) => x.id === ex);
  const rows = examRows(state, ex, cls);
  // subjects already used in this exam + today's subject list (so new subjects get a column)
  const subs = [...new Set([...examSubjects(state, ex, cls), ...subjects()])];
  const avg = subs.map((k) => subjAvg(state, ex, cls, k));
  return (
    <div className="space-y-4">
      <Card c="p-4 flex flex-col md:flex-row gap-3 md:items-end">
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t("cls")}</div>
          <Seg val={cls} on={setCls} opts={classOpts(t)} />
        </div>
        <div className="flex-1 md:max-w-sm">
          <div className="text-xs font-semibold text-slate-500 mb-1.5">{t("exam")}</div>
          <select className="fld" value={ex} onChange={(e2) => setEx(e2.target.value)}>
            {EXAMS.map((x) => (<option key={x.id} value={x.id}>{tx(x.name)} ({t("max")} {x.max})</option>))}
          </select>
        </div>
        <div className="text-xs text-slate-500 md:pb-3">{t("grade")}: A+ ≥90 · A ≥80 · B+ ≥70 · B ≥60 · C+ ≥50 · C ≥40 · D+ ≥30</div>
      </Card>
      <Card c="overflow-hidden">
        <div className="scroll">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {[t("roll"), t("name"), ...subs.map((k) => t("sub_" + k)), t("total"), "%", t("grade"), t("rank")].map((h, i) => (
                    <th key={i} className={"px-3 py-3 font-semibold whitespace-nowrap " + (i > 1 ? "text-center" : "text-left")}>
                      {h}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                  <tr key={r.s.id} className="border-t border-slate-100 hover:bg-navy-50/40">
                    <td className="px-3 py-1.5 text-slate-400 tabular-nums">{r.s.roll}</td>
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap">{tx(r.s.name)}</td>
                    {subs.map((k) => {
                        const v = r.sm[k];
                        const low = v != null && v !== "" && v / e.max < 0.4;
                        return (
                          <td key={k} className="px-1.5 py-1.5 text-center">
                            <input type="number" inputMode="numeric" min="0" max={e.max} value={v ?? ""} onChange={(ev) => {
                                const x = ev.target.value;
                                dispatch({ type: "MARK", exam: ex, sid: r.s.id, sub: k, val: x === "" ? "" : clamp(Math.round(+x), 0, e.max) });
                              }} className={"w-16 h-10 text-center rounded-lg border tabular-nums " + (low ? "border-rose-300 bg-rose-50 text-rose-700" : "border-slate-200")} />
                          </td>
                        );
                      })}
                    <td className="px-3 text-center font-semibold tabular-nums">{r.total || "—"}</td>
                    <td className="px-3 text-center tabular-nums">{r.pct == null ? "—" : r.pct.toFixed(1)}</td>
                    <td className="px-3 text-center">
                      <Badge k={r.pct == null ? "gray" : r.pct >= 60 ? "green" : r.pct >= 40 ? "yellow" : "red"}>
                        {r.grade}
                      </Badge>
                    </td>
                    <td className="px-3 text-center font-bold text-navy-800">{r.rank ?? "—"}</td>
                  </tr>
                ))}
            </tbody>
            <tfoot className="bg-slate-50 text-slate-600">
              <tr>
                <td className="px-3 py-3" colSpan="2">{t("class_avg")}</td>
                {avg.map((a, i) => (<td key={i} className="text-center font-semibold tabular-nums">{a == null ? "—" : Math.round(a) + "%"}</td>))}
                <td colSpan="4" />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
