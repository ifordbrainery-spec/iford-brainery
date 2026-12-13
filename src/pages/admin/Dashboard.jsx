import { attPct } from '../../store/selectors.js';
import { admissionYear } from '../../lib/school.js';
import { classIds } from '../../lib/school.js';
import { PostList } from '../../components/PostList.jsx';
import { LineChart } from '../../components/charts.jsx';
import { Avatar, Badge, Card, Empty, H, Meter, STC, STK, Stat, WaBtn } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { CURM } from '../../data/constants.js';
import { absMsg } from '../../lib/messages.js';
import { TODAY, isHoliday, money } from '../../lib/utils.js';
import { feesOf } from '../../store/selectors.js';

export function AdminDash({ go }) {
  const { state, D, t, tx, lang } = useApp();
  const f = useFmt();
  const studs = state.students;
  let P = 0, tot = 0;
  // today: absent students (whole day, or the periods they missed) and the day's present share
  const abs = {};
  const pm = /* @__PURE__ */ new Set();
  Object.entries(state.attendance).forEach(([k, rec]) => {
    if (!k.startsWith(TODAY + "|")) return;
    const [, c, p] = k.split("|");
    pm.add(c + "|" + p);
    Object.entries(rec).forEach(([sid, v]) => { if (v === "A") (abs[sid] = abs[sid] || []).push(+p); });
  });
  const todayAll = attPct(studs.map((s) => D.dayOf(s.id, TODAY)));
  const todayPct = todayAll.pct;
  // Academic Fee this year: collected vs. target (the SPARENZA Fest Fund is shown under it, separately)
  const fees = studs.map((s) => feesOf(state, s));
  const exp = fees.reduce((a, x) => a + x.academic.target, 0);
  const col = fees.reduce((a, x) => a + x.academic.paid, 0);
  const fund = fees.reduce((a, x) => a + x.fund.paid, 0);
  const fundT = fees.reduce((a, x) => a + x.fund.target, 0);
  const days = D.days.slice(-10); // last 10 school days (Sat–Thu; Fridays are left out)
  const friday = isHoliday(TODAY);
  const dayPct = (d, c) => D.classDay(c, d).pct;
  const byCls = classIds().map((c) => {
    const o = { paid: 0, pending: 0, overdue: 0 }; // paid · part paid / up to date · nothing paid yet or behind
    studs.filter((s) => s.cls === c).forEach((s) => { const st = feesOf(state, s).academic.status; if (st === "paid") o.paid++; else if (st === "partial" || st === "ontrack") o.pending++; else if (st !== "na") o.overdue++; });
    return [c, o];
  });
  const yearApps = state.applicants.filter((a) => String(a.year || admissionYear()) === String(admissionYear()));
  const appC = {};
  yearApps.forEach((a) => appC[a.status] = (appC[a.status] || 0) + 1);
  const absList = Object.entries(abs).map(([sid, ps]) => ({ s: D.byId[sid], ps: ps.sort() })).filter((x) => x.s);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon="users" label={t("total_students")} value={studs.length}>
          <div className="mt-4 flex gap-2 flex-wrap">
            {classIds().map((c) => <Badge key={c} k="blue">{t("cls" + c)}: {studs.filter((s) => s.cls === c).length}</Badge>)}
          </div>
        </Stat>
        <Stat icon="calendar" label={t("today_att")} value={todayPct == null ? "—" : todayPct + "%"} sub={todayPct == null ? (friday ? t("friday_holiday") : t("not_marked")) : `${t("present")} ${todayAll.P + todayAll.L} · ${t("absent")} ${todayAll.A} · ${t("leave")} ${todayAll.E}`}>
          <div className="mt-4"><Meter pct={todayPct} color="#059669" /></div>
        </Stat>
        <Stat icon="wallet" label={t("fk_academic") + " · " + t("fee_paid")} value={money(col)} sub={`${t("fee_target")} ${money(exp)} · ${t("fk_fund")} ${money(fund)} / ${money(fundT)}`}>
          <div className="mt-4"><Meter pct={col / exp * 100} /></div>
        </Stat>
        <Stat icon="userPlus" label={t("apps")} value={yearApps.length}>
          <div className="mt-4 flex gap-1.5 flex-wrap">
            {["applied", "interview", "admitted", "waiting"].map((k) => (<Badge key={k} k={STC[k]}>{t(STK[k])}: {appC[k] || 0}</Badge>))}
          </div>
        </Stat>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card c="p-5 lg:col-span-2">
          <H>{t("att_trend")}</H>
          <LineChart labels={days.map((d) => d.slice(8) + "/" + d.slice(5, 7))} max={100} min={60} series={classIds().filter((c) => studs.some((s) => s.cls === c)).map((c, i) => ({ name: t("cls" + c), color: ['#36429c', '#0f766e', '#b45309', '#be123c', '#6d28d9', '#0369a1'][i % 6], values: days.map((d) => dayPct(d, c)) }))} />
        </Card>
        <Card c="p-5">
          <H right={(<Badge k={absList.length ? "red" : "green"}>{absList.length}</Badge>)}>
            {t("absent_today")}
          </H>
          {absList.length ? (
              <ul className="divide-y divide-slate-100">
                {absList.map(({ s, ps }) => (
                    <li key={s.id} className="py-2.5 flex items-center gap-3">
                      <Avatar name={s.name} photo={s.photo} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm truncate">{tx(s.name)}</div>
                        <div className="text-xs text-slate-500">{t("cls" + s.cls)} · {ps.includes(0) ? t("full_day") : t("period") + " " + ps.join(", ")}</div>
                      </div>
                      <WaBtn small phone={s.whatsapp || s.phone} label="WhatsApp" text={absMsg(lang, s, TODAY, ps, f)} />
                    </li>
                  ))}
              </ul>
            ) : (<Empty />)}
        </Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card c="p-5">
          <H>{t("fee_by_class")} · {t("fk_academic")}</H>
          <div className="space-y-5">
            {byCls.map(([c, o]) => {
                const n = o.paid + o.pending + o.overdue;
                return (
                  <div key={c}>
                    <div className="flex justify-between text-sm font-semibold mb-2">
                      <span>{t("cls" + c)}</span>
                      <span className="text-slate-500 font-medium">{n} {t("students_n")}</span>
                    </div>
                    <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
                      <div style={{ width: o.paid / (n || 1) * 100 + "%" }} className="bg-emerald-500" />
                      <div style={{ width: o.pending / (n || 1) * 100 + "%" }} className="bg-amber-400" />
                      <div style={{ width: o.overdue / (n || 1) * 100 + "%" }} className="bg-rose-700" />
                    </div>
                    <div className="flex gap-1.5 flex-wrap mt-2">
                      <Badge k="green">{t("fst_paid")} {o.paid}</Badge>
                      <Badge k="yellow">{t("fst_partial")} {o.pending}</Badge>
                      <Badge k="red">{t("fee_balance")} {o.overdue}</Badge>
                    </div>
                  </div>
                );
              })}
          </div>
          <button onClick={() => go("fees")} className="mt-5 text-sm font-semibold text-navy-600 hover:underline">{t("n_fees")} →</button>
        </Card>
        <Card c="p-5 lg:col-span-2">
          <H right={(
              <button onClick={() => go("posts")} className="text-sm font-semibold text-navy-600 hover:underline">{t("n_posts")} →</button>
            )}>
            {t("recent")}
          </H>
          <PostList posts={state.posts.slice(0, 4)} />
        </Card>
      </div>
    </div>
  );
}
