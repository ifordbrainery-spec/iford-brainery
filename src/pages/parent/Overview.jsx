import { examCat, exams } from '../../lib/school.js';
import { FestBanner } from '../fest/FestBanner.jsx';
import { PostList, postsFor } from '../../components/PostList.jsx';
import { Remarks } from '../../components/Remarks.jsx';
import { Avatar, Card, Empty, H, Meter, SBadge, Stat } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { TODAY, money, parseD } from '../../lib/utils.js';
import { feesOf, lastExamOf } from '../../store/selectors.js';
import { FeeBadge } from '../../components/fees.jsx';

export function ChildHeader({ sid }) {
  const { D, t, tx } = useApp();
  const s = D.byId[sid];
  return (
    <Card c="p-5 flex items-center gap-4 flex-wrap bg-gradient-to-r from-navy-800 to-navy-600 !border-0 text-white">
      <Avatar name={s.name} photo={s.photo} size={64} />
      <div className="min-w-0 flex-1">
        <div className="text-xl font-extrabold">{tx(s.name)}</div>
        <div className="text-navy-100 text-sm">{t("cls" + s.cls)} · {t("roll")} {s.roll} · {t("father")}: {tx(s.father)}</div>
      </div>
    </Card>
  );
}

export function UpExams() {
  const { t, tx } = useApp();
  const f = useFmt();
  const l = exams().filter((e) => (e.end || e.date) >= TODAY).slice(0, 3);
  return l.length ? (
    <ul className="space-y-2.5">
      {l.map((e) => (
          <li key={e.id} className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-xl bg-navy-50 text-navy-700 grid place-items-center text-center leading-none shrink-0">
              <span>
                <b className="block text-lg">{parseD(e.date).getDate()}</b>
                <span className="text-[10px] font-semibold">{f.d(e.date, { month: "short" })}</span>
              </span>
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-sm">{tx(e.name)} <span className={'ml-1 text-[11px] font-bold rounded px-1.5 py-0.5 ' + (examCat(e) === 'kitab' ? 'bg-violet-100 text-violet-800' : 'bg-navy-50 text-navy-700')}>{t('cat_' + examCat(e))}</span></span>
              <span className="block text-xs text-slate-500">{f.d(e.date)}{e.end ? " – " + f.d(e.end) : ""}</span>
            </span>
          </li>
        ))}
    </ul>
  ) : (<Empty />);
}

export function ParentOverview({ sid, go }) {
  const { state, D, t, tx } = useApp();
  const s = D.byId[sid];
  const a = D.attStat(sid);
  const le = lastExamOf(state, sid, s.cls);
  const fees = feesOf(state, s);
  const feeDue = fees.academic.dueNow + fees.fund.balance;
  const posts = postsFor(state.posts, s.cls, ["notice"]);
  return (
    <div className="space-y-4">
      <ChildHeader sid={sid} />
      <FestBanner onOpen={() => go('p_fest')} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat icon="calendar" label={t("att_pct")} value={a.pct == null ? "—" : a.pct + "%"} sub={`${t("absent")} ${a.A} · ${t("leave")} ${a.E} (${t("days_word")})`}>
          <div className="mt-3">
            <Meter pct={a.pct} color={a.pct >= 90 ? "#059669" : a.pct >= 75 ? "#d97706" : "#e11d48"} />
          </div>
        </Stat>
        <Stat icon="chart" label={t("last_exam")} value={le ? Math.round(le.r.pct) + "%" : "—"} sub={le ? `${tx(le.e.name)} · ${t("grade")} ${le.r.grade} · ${t("rank")} ${le.r.rank}` : ""} />
        <Stat icon="wallet" label={t("fee_due")} value={money(feeDue)} sub={`${t("fk_academic")} ${money(fees.academic.balance)} · ${t("fk_fund")} ${money(fees.fund.balance)}`}>
          <div className="mt-3 flex gap-1.5 flex-wrap"><FeeBadge st={fees.academic.status} /></div>
        </Stat>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card c="p-5"><H>{t("up_exams")}</H><UpExams /></Card>
        <Card c="p-5"><H>{t("remarks")}</H><Remarks sid={sid} limit={3} /></Card>
        <Card c="p-5">
          <H right={(<button onClick={() => go("p_notice")} className="text-sm font-semibold text-navy-600">→</button>)}>
            {t("recent_notices")}
          </H>
          <PostList posts={posts.slice(0, 3)} />
        </Card>
      </div>
    </div>
  );
}
