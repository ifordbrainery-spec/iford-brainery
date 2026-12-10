import { examSubjects } from '../../store/selectors.js';
import { useState } from 'react';
import { LineChart, PairBars } from '../../components/charts.jsx';
import { Badge, Card, Empty, H, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { EXAM_CATS, examCat, examMax, exams, findExam } from '../../lib/school.js';
import { TODAY } from '../../lib/utils.js';
import { ProgressCardButton } from '../../components/ProgressCard.jsx';
import { examRows, examsWith, gradeOf, subjAvg } from '../../store/selectors.js';

export function ParentMarks({ sid, student }) {
  const { state, D, t, tx } = useApp();
  const s = D.byId[sid];
  // Kitab and School results are shown separately (own totals, %, grade, rank, trend)
  const [cat, setCat] = useState(() => examCat(examsWith(state, sid).slice(-1)[0]));
  const exs = examsWith(state, sid, cat);
  const [pick, setEx] = useState(null);
  const ex = exs.some((x) => x.id === pick) ? pick : exs.length ? exs[exs.length - 1].id : null;
  const catBar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Seg val={cat} on={(c) => { setCat(c); setEx(null); }} opts={EXAM_CATS.map((c) => [c, t('cat_' + c) + ` (${examsWith(state, sid, c).length})`])} />
      <ProgressCardButton primary sids={[sid]} />
    </div>
  );
  if (!exs.length) {
    const next = exams(cat).find((x) => (x.end || x.date || '') >= TODAY);
    return (
      <div className="space-y-4">
        {catBar}
        <Card c="p-6 text-center"><Empty /><p className="text-sm text-slate-500">{t('no_results_cat').replace('{x}', t('cat_' + cat))}{next ? ' · ' + t('next_exam') + ': ' + tx(next.name) : ''}</p></Card>
      </div>
    );
  }
  const e = findExam(ex) || exs[exs.length - 1];
  const r = examRows(state, ex, s.cls).find((x) => x.s.id === sid);
  const n = state.students.filter((x) => x.cls === s.cls).length;
  const trendA = exs.map((x) => examRows(state, x.id, s.cls).find((y) => y.s.id === sid).pct);
  const trendB = exs.map((x) => {
    const rr = examRows(state, x.id, s.cls).filter((y) => y.pct != null);
    return rr.reduce((a, y) => a + y.pct, 0) / rr.length;
  });
  return (
    <div className="space-y-4">
      {catBar}
      <Seg val={ex} on={setEx} opts={exs.map((x) => [x.id, tx(x.name)])} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card c="overflow-hidden">
          <div className="p-5 flex items-center justify-between gap-3 border-b border-slate-100 flex-wrap">
            <div>
              <div className="text-sm text-slate-500">{t('cat_' + cat)} · {tx(e.name)}</div>
              <div className="text-3xl font-extrabold text-navy-900">{Math.round(r.pct)}%</div>
            </div>
            <div className="flex gap-2">
              <div className="text-center rounded-xl bg-navy-50 px-4 py-2">
                <div className="text-xs text-slate-500">{t("grade")}</div>
                <div className="text-xl font-extrabold text-navy-800">{r.grade}</div>
              </div>
              <div className="text-center rounded-xl bg-navy-50 px-4 py-2">
                <div className="text-xs text-slate-500">{t("rank")}</div>
                <div className="text-xl font-extrabold text-navy-800">
                  {r.rank}
                  <span className="text-sm text-slate-400">/{n}</span>
                </div>
              </div>
            </div>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500 text-left">
                <th className="px-5 py-2.5 font-semibold">{t("subject")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("marks")}</th>
                <th className="px-5 py-2.5 font-semibold text-right">{t("grade")}</th>
              </tr>
            </thead>
            <tbody>
              {examSubjects(state, ex, s.cls).map((k) => {
                  const p = r.sm[k] / examMax(e, s.cls, k) * 100;
                  return (
                    <tr key={k} className="border-t border-slate-100">
                      <td className="px-5 py-2.5 font-medium">{t("sub_" + k)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {r.sm[k]}
                        <span className="text-slate-400">/{examMax(e, s.cls, k)}</span>
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <Badge k={p >= 60 ? "green" : p >= 40 ? "yellow" : "red"}>{gradeOf(p)}</Badge>
                      </td>
                    </tr>
                  );
                })}
              <tr className="border-t-2 border-slate-200 font-bold">
                <td className="px-5 py-3">{t("total")}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {r.total}
                  <span className="text-slate-400 font-normal">/{r.maxTotal}</span>
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </Card>
        <Card c="p-5">
          <H>{student ? t("you") + " vs " + t("class_avg") : t("vs_avg")}</H>
          <PairBars aName={student ? t("you") : tx(s.name)} bName={t("class_avg")} rows={examSubjects(state, ex, s.cls).map((k) => ({ label: t("sub_" + k), a: r.sm[k] / examMax(e, s.cls, k) * 100, b: subjAvg(state, ex, s.cls, k) }))} />
        </Card>
      </div>
      <Card c="p-5">
        <H>{t("trend")} · {t('cat_' + cat)}</H>
        <LineChart labels={exs.map((x) => tx(x.name).replace(/Unit Test /, "UT ").replace(/ Exam$/, ""))} min={0} max={100} series={[{ name: student ? t("you") : tx(s.name), color: "#36429c", values: trendA }, { name: t("class_avg"), color: "#94a3b8", values: trendB, dash: true }]} />
      </Card>
    </div>
  );
}
