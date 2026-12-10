import { PostList, postsFor } from '../../components/PostList.jsx';
import { EXAM_CATS, periodTime } from '../../lib/school.js';
import { FestBanner } from '../fest/FestBanner.jsx';
import { Avatar, Badge, Card, Empty, H, Meter, SBadge, Stat } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { timetable } from '../../data/constants.js';
import { TODAY, addDays } from '../../lib/utils.js';
import { dayStat, examRows, examsWith, lastExamOf } from '../../store/selectors.js';

export function StudentDash({ sid, go }) {
  const { state, D, t, tx, lang } = useApp();
  const f = useFmt();
  const s = D.byId[sid];
  const a = D.attStat(sid);
  const tt = timetable(s.cls, TODAY);
  const st = dayStat(state, sid, s.cls, TODAY);
  const lk = lastExamOf(state, sid, s.cls, 'kitab');  // Kitab and School results are kept apart
  const ls = lastExamOf(state, sid, s.cls, 'school');
  const hw = state.posts.filter((p) => p.type === "homework" && (p.cls === s.cls || p.cls === "all") && (!p.due || p.due >= addDays(TODAY, -3)));
  const notices = postsFor(state.posts, s.cls, ['notice']).slice(0, 3);
  const left = hw.filter((p) => !state.done[sid + "|" + p.id]).length;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-navy-800 to-navy-600 text-white p-5 flex items-center gap-4">
        <Avatar name={s.name} photo={s.photo} size={60} />
        <div>
          <div className="text-navy-100 text-sm">{t("greet")},</div>
          <div className="text-2xl font-extrabold">{tx(s.name)}</div>
          <div className="text-navy-100 text-sm">{f.wd(TODAY)}, {f.d(TODAY)} · {t("cls" + s.cls)}</div>
        </div>
      </div>
      <FestBanner onOpen={() => go?.('s_fest')} />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon="calendar" label={t("att_pct")} value={a.pct == null ? "—" : a.pct + "%"}>
          <div className="mt-3"><Meter pct={a.pct} color="#059669" /></div>
        </Stat>
        <Stat icon="book" label={t("todo")} value={left} sub={`${hw.length - left} ${lang === "ml" ? "പൂർത്തിയായി" : "done"}`} />
        {[['kitab', lk], ['school', ls]].map(([c, le]) => (
          <Stat key={c} icon="chart" label={`${t("last_exam")} · ${t('cat_' + c)}`} value={le ? Math.round(le.r.pct) + "%" : "—"} sub={le ? `${tx(le.e.name)} · ${le.r.grade} · ${t("rank")} ${le.r.rank}` : ""} />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card c="p-5">
          <H>{t("timetable")}</H>
          {!tt ? (<div className="text-sm text-slate-500">{t("noclass")}</div>) : (
              <ol className="space-y-2">
                {tt.map((k, i) => (
                    <li key={i} className="grid grid-cols-[3.6rem_1fr_auto] items-center gap-3 rounded-xl px-3 py-2.5 bg-slate-50">
                      <span className="text-lg font-extrabold text-navy-800 tabular-nums">{periodTime(i, s.cls) || 'P' + (i + 1)}</span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-sm">{k ? t("sub_" + k) : "—"}</span>
                        <span className="block text-xs text-slate-500">{t("period")} {i + 1}</span>
                      </span>
                      {st[i] ? (<SBadge st={st[i]} />) : (<span />)}
                    </li>
                  ))}
              </ol>
            )}
        </Card>
        <Card c="p-5"><H>{t("todo")}</H><PostList posts={hw} sid={sid} /></Card>
      </div>
      <Card c="p-5"><H>{t("recent_notices")}</H><PostList posts={notices} /></Card>
      <Card c="p-5"><H>{t("results")}</H><ResultsTable sid={sid} /></Card>
    </div>
  );
}

export function ResultsTable({ sid }) {
  const { state, D, t, tx } = useApp();
  const s = D.byId[sid];
  // one table per stream — Kitab and School totals, %, grades and ranks are never combined
  return (
    <div className="space-y-5">
      {EXAM_CATS.map((c) => {
        const exs = examsWith(state, sid, c);
        return (
          <div key={c}>
            <div className="text-sm font-bold text-navy-800 mb-1">{t('cat_' + c)}</div>
            {!exs.length ? <p className="text-sm text-slate-500">{t('no_results_cat').replace('{x}', t('cat_' + c))}</p> : (
              <div className="scroll">
                <table className="w-full text-sm min-w-[480px]">
                  <thead>
                    <tr className="text-left text-slate-500">
                      <th className="py-2 pr-3 font-semibold">{t("exam")}</th>
                      <th className="py-2 pr-3 font-semibold text-right">{t("total")}</th>
                      <th className="py-2 pr-3 font-semibold text-right">%</th>
                      <th className="py-2 pr-3 font-semibold text-center">{t("grade")}</th>
                      <th className="py-2 font-semibold text-center">{t("rank")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exs.map((e) => {
                      const r = examRows(state, e.id, s.cls).find((x) => x.s.id === sid);
                      return (
                        <tr key={e.id} className="border-t border-slate-100">
                          <td className="py-2.5 pr-3 font-medium">{tx(e.name)}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">{r.total}/{r.maxTotal}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums font-semibold">{Math.round(r.pct)}</td>
                          <td className="py-2.5 pr-3 text-center"><Badge k={r.pct >= 60 ? "green" : r.pct >= 40 ? "yellow" : "red"}>{r.grade}</Badge></td>
                          <td className="py-2.5 text-center font-bold text-navy-800">{r.rank}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
