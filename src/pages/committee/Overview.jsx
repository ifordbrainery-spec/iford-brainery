import { admissionYear } from '../../lib/school.js';
import { classIds, monthlyRate } from '../../lib/school.js';
// Committee members: read-only overview of the whole institution.
import { useMemo } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { LineChart } from '../../components/charts.jsx';
import { Leaderboard } from '../../components/points.jsx';
import { PostList } from '../../components/PostList.jsx';
import { Avatar, Badge, Card, Empty, H, Meter, STC, STK, Stat } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { CURM, EXAMS, FEE_MONTHS } from '../../data/constants.js';
import { TODAY, money } from '../../lib/utils.js';
import { examRows, examSubjects, feeOf, subjAvg } from '../../store/selectors.js';

export function CommitteeOverview({ go }) {
  const { state, D, t, tx } = useApp();
  const f = useFmt();
  const studs = state.students;
  const byCls = (c) => studs.filter((s) => s.cls === c);

  // attendance: share of marked periods that were present or late
  const att = useMemo(() => {
    const day = {}; const month = {};
    Object.entries(state.attendance).forEach(([k, rec]) => {
      const [d, c] = k.split('|');
      const m = d.slice(0, 7);
      Object.values(rec).forEach((v) => {
        const ok = v !== 'A' ? 1 : 0;
        for (const key of [d + '|' + c, d]) { (day[key] ||= [0, 0]); day[key][0] += ok; day[key][1]++; }
        (month[m] ||= [0, 0]); month[m][0] += ok; month[m][1]++;
      });
    });
    return { day, month };
  }, [state.attendance]);
  const pct = (x) => (x && x[1] ? (x[0] / x[1]) * 100 : null);
  const days = D.days.slice(-20);
  const today = pct(att.day[TODAY]);
  const thisMonth = pct(att.month[TODAY.slice(0, 7)]);
  const months = Object.keys(att.month).sort();

  // fees (up to the current month)
  const monthsSoFar = FEE_MONTHS.filter((m) => m <= CURM).length;
  const feeFor = (c) => {
    const n = byCls(c).filter((s) => feeOf(s, D.paid).overall !== 'na').length;
    const expected = n * monthsSoFar * monthlyRate(c);
    const collected = state.payments.filter((p) => D.byId[p.sid]?.cls === c && p.month <= CURM).reduce((a, p) => a + p.amount, 0);
    return { expected, collected };
  };
  const totalCollected = state.payments.reduce((a, p) => a + p.amount, 0);
  const outstanding = studs.reduce((a, s) => a + feeOf(s, D.paid).due, 0);

  // academics: latest exam that has marks
  const exam = [...EXAMS].reverse().find((e) => Object.keys(state.marks[e.id] || {}).length);
  const active = classIds().filter((c) => byCls(c).length);
  const acad = exam && active.map((c) => {
    const rows = examRows(state, exam.id, c).filter((r) => r.pct != null);
    const avg = rows.length ? rows.reduce((a, r) => a + r.pct, 0) / rows.length : null;
    const pass = rows.length ? (rows.filter((r) => r.pct >= 40).length / rows.length) * 100 : null;
    const top = [...rows].sort((a, b) => a.rank - b.rank).slice(0, 3);
    return { c, avg, pass, top };
  });

  const acadSubs = exam ? [...new Set(active.flatMap((c) => examSubjects(state, exam.id, c)))] : [];
  const yearApps = state.applicants.filter((a) => String(a.year || admissionYear()) === String(admissionYear()));
  const appC = {};
  yearApps.forEach((a) => { appC[a.status] = (appC[a.status] || 0) + 1; });
  const notices = state.posts.filter((p) => p.type === 'notice').slice(0, 4);
  const mgmt = state.committee.filter((m) => ['president', 'secretary', 'treasurer', 'principal', 'director'].includes(m.role));
  const pctTxt = (v) => (v == null ? '—' : Math.round(v) + '%');

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-navy-50 text-navy-800 text-sm px-4 py-2.5 flex items-center gap-2"><Icon n="shield" s={16} />{t('readonly_note')}</div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon="users" label={t('total_students')} value={studs.length}>
          <div className="mt-4 flex gap-2 flex-wrap">{classIds().map((c) => <Badge key={c} k="blue">{t('cls' + c)}: {byCls(c).length}</Badge>)}</div>
        </Stat>
        <Stat icon="calendar" label={t('today_att')} value={pctTxt(today)} sub={`${t('this_month')}: ${pctTxt(thisMonth)}`}>
          <div className="mt-4"><Meter pct={today ?? thisMonth} color="#059669" /></div>
        </Stat>
        <Stat icon="wallet" label={t('collected_y')} value={money(totalCollected)} sub={`${t('outstanding')}: ${money(outstanding)}`}>
          <div className="mt-4"><Meter pct={(totalCollected / Math.max(1, totalCollected + outstanding)) * 100} /></div>
        </Stat>
        <Stat icon="userPlus" label={t('apps')} value={yearApps.length}>
          <div className="mt-4 flex gap-1.5 flex-wrap">{['applied', 'interview', 'admitted', 'waiting'].map((k) => <Badge key={k} k={STC[k]}>{t(STK[k])}: {appC[k] || 0}</Badge>)}</div>
        </Stat>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card c="p-5 lg:col-span-2">
          <H>{t('att_trend_20')}</H>
          <LineChart labels={days.map((d) => d.slice(8) + '/' + d.slice(5, 7))} min={60} max={100}
            series={active.map((c, i) => ({ name: t('cls' + c), color: ['#36429c', '#0f766e', '#b45309', '#be123c', '#6d28d9', '#0369a1'][i % 6], values: days.map((d) => pct(att.day[d + '|' + c])) }))} />
        </Card>
        <Card c="p-5">
          <H>{t('att_by_month')}</H>
          <div className="space-y-3">
            {months.map((m) => {
              const v = pct(att.month[m]);
              return (
                <div key={m}>
                  <div className="flex justify-between text-sm mb-1"><span className="font-medium">{f.m(m)}</span><span className="font-bold tabular-nums">{pctTxt(v)}</span></div>
                  <Meter pct={v} color={v >= 90 ? '#059669' : v >= 80 ? '#d97706' : '#e11d48'} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card c="p-5">
          <H right={<button onClick={() => go('fees')} className="text-sm font-semibold text-navy-600">{t('details')} →</button>}>{t('fee_summary')}</H>
          <div className="space-y-5">
            {active.map((c) => {
              const { expected, collected } = feeFor(c);
              return (
                <div key={c}>
                  <div className="flex justify-between text-sm font-semibold mb-1.5"><span>{t('cls' + c)}</span><span className="tabular-nums">{money(collected)} <span className="text-slate-400 font-normal">/ {money(expected)}</span></span></div>
                  <Meter pct={(collected / Math.max(1, expected)) * 100} h={10} />
                  <div className="text-xs text-slate-500 mt-1">{t('due')}: {money(Math.max(0, expected - collected))} · {t('upto')} {f.m(CURM)}</div>
                </div>
              );
            })}
          </div>
        </Card>
        <Card c="p-5">
          <H>{t('academic')}{exam ? ' · ' + tx(exam.name) : ''}</H>
          {acad ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {acad.map((a) => (
                  <div key={a.c} className="rounded-xl bg-slate-50 p-3 min-w-0">
                    <div className="text-sm font-bold text-navy-800">{t('cls' + a.c)}</div>
                    <div className="text-2xl font-extrabold text-navy-900 tabular-nums">{pctTxt(a.avg)}</div>
                    <div className="text-xs text-slate-500">{t('class_avg')} · {t('pass_rate')} {pctTxt(a.pass)}</div>
                    <ol className="mt-2 space-y-1">{a.top.map((r) => <li key={r.s.id} className="text-xs flex gap-1.5 min-w-0"><b className="text-navy-700">#{r.rank}</b><span className="truncate">{tx(r.s.name)}</span><span className="ml-auto tabular-nums text-slate-500">{Math.round(r.pct)}%</span></li>)}</ol>
                  </div>
                ))}
              </div>
              <table className="w-full text-sm">
                <thead><tr className="text-slate-500 text-left"><th className="py-1.5 font-semibold">{t('subject')}</th>{acad.map((a) => <th key={a.c} className="py-1.5 font-semibold text-right">{t('cls' + a.c)}</th>)}</tr></thead>
                <tbody>{acadSubs.map((k) => <tr key={k} className="border-t border-slate-100"><td className="py-1.5">{t('sub_' + k)}</td>{acad.map((a) => <td key={a.c} className="py-1.5 text-right tabular-nums">{pctTxt(subjAvg(state, exam.id, a.c, k))}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ) : <Empty />}
        </Card>
      </div>

      <section>
        <h2 className="text-xl font-extrabold text-navy-900 mb-3">{t('ranking')}</h2>
        <Leaderboard />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card c="p-5 lg:col-span-2"><H>{t('recent')}</H><PostList posts={notices} /></Card>
        <Card c="p-5">
          <H right={<button onClick={() => go('comm')} className="text-sm font-semibold text-navy-600">→</button>}>{t('management')}</H>
          <ul className="space-y-3">
            {mgmt.map((m) => (
              <li key={m.id} className="flex items-center gap-3"><Avatar name={m.name} photo={m.photo} size={36} /><span className="min-w-0"><span className="block text-sm font-semibold truncate">{tx(m.name)}</span><span className="block text-xs text-slate-500">{t('rk_' + m.role)}</span></span></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// Read-only list of all homework, study material and notices.
export function CommitteeNotices() {
  const { state } = useApp();
  return <Card c="p-5"><PostList posts={state.posts} /></Card>;
}

// Read-only ranking page.
export function CommitteeRanking() {
  return <Leaderboard />;
}
