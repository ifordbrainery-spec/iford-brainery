import { EXAM_CATS, examCat, examMax } from '../../lib/school.js';
import { useState } from 'react';
import { examSubjects } from '../../store/selectors.js';
import { Icon } from '../../components/Icon.jsx';
import { LineChart, PairBars } from '../../components/charts.jsx';
import { Card, Empty, H, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { examsWith, subjAvg } from '../../store/selectors.js';

export function Analysis({ sid }) {
  const { state, D, t, tx } = useApp();
  const s = D.byId[sid];
  // analysis per stream: Kitab subjects and School subjects are never averaged together
  const [cat, setCat] = useState(() => examCat(examsWith(state, sid).slice(-1)[0]));
  const exs = examsWith(state, sid, cat);
  const catSeg = <Seg val={cat} on={setCat} opts={EXAM_CATS.map((c) => [c, t('cat_' + c)])} />;
  if (!exs.length) return (<div className="space-y-4">{catSeg}<Card c="p-6 text-center"><Empty /><p className="text-sm text-slate-500">{t('no_results_cat').replace('{x}', t('cat_' + cat))}</p></Card></div>);
  const subs = [...new Set(exs.flatMap((e) => examSubjects(state, e.id, s.cls)))];
  const rows = subs.map((k) => {
    const withK = exs.filter((e) => state.marks[e.id][sid][k] != null);
    const a = withK.reduce((acc, e) => acc + state.marks[e.id][sid][k] / examMax(e, s.cls, k) * 100, 0) / Math.max(1, withK.length);
    const b = withK.reduce((acc, e) => acc + (subjAvg(state, e.id, s.cls, k) || 0), 0) / Math.max(1, withK.length);
    return { k, label: t("sub_" + k), a, b };
  }).sort((x, y) => y.a - x.a);
  const top = rows.slice(0, 2), low = rows.slice(-2).reverse();
  const Box = ({ title, list, good }) => (
    <Card c={"p-5 " + (good ? "!border-emerald-200 bg-emerald-50/50" : "!border-amber-200 bg-amber-50/50")}>
      <div className={"flex items-center gap-2 font-bold mb-3 " + (good ? "text-emerald-800" : "text-amber-800")}>
        <Icon n={good ? "trend" : "alert"} s={18} />
        {title}
      </div>
      <ul className="space-y-2">
        {list.map((r) => (
            <li key={r.k} className="flex items-baseline justify-between gap-3">
              <span className="font-semibold text-slate-800">{r.label}</span>
              <span className="text-2xl font-extrabold text-navy-900 tabular-nums">{Math.round(r.a)}%</span>
            </li>
          ))}
      </ul>
      <p className="text-xs text-slate-600 mt-3">{good ? t("tip_s") : t("tip_f")}</p>
    </Card>
  );
  return (
    <div className="space-y-4">
      {catSeg}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Box title={t("strong")} list={top} good />
        <Box title={t("focus")} list={low} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card c="p-5">
          <H>{t("subj_avg")} · {t("avg_all")}</H>
          <PairBars aName={t("you")} bName={t("class_avg")} rows={rows} />
        </Card>
        <Card c="p-5">
          <H>{t("trend")} · {t('cat_' + cat)}</H>
          <LineChart labels={exs.map((x) => tx(x.name).replace(/Unit Test /, "UT ").replace(/ Exam$/, ""))} series={subs.map((k, i) => ({ name: t("sub_" + k), color: ["#36429c", "#0f766e", "#b45309", "#be123c", "#6d28d9", "#0369a1", "#a16207", "#15803d"][i % 8], values: exs.map((e) => (state.marks[e.id][sid][k] != null ? state.marks[e.id][sid][k] / examMax(e, s.cls, k) * 100 : null)) }))} />
        </Card>
      </div>
    </div>
  );
}
