import { classIds } from './lib/school.js';
import { useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ApplyForm } from './components/ApplyForm.jsx';
import { Icon } from './components/Icon.jsx';
import { Btn, Card, Field, H, LangToggle, Logo, Modal, Seg } from './components/ui.jsx';
import { changeOwnPassword } from './services/usersService.js';
import { Ctx } from './context.js';
import { makeT, makeTx } from './lib/i18n.js';
import { TODAY, parseD } from './lib/utils.js';
import { Login } from './pages/Login.jsx';
import { Committee } from './pages/Committee.jsx';
import { Admissions } from './pages/admin/Admissions.jsx';
import { Attendance } from './pages/admin/Attendance.jsx';
import { AdminDash } from './pages/admin/Dashboard.jsx';
import { Fees } from './pages/admin/Fees.jsx';
import { Marks } from './pages/admin/Marks.jsx';
import { Posts } from './pages/admin/Posts.jsx';
import { Students } from './pages/admin/Students.jsx';
import { Points } from './pages/admin/Points.jsx';
import { MyPoints } from './pages/shared/MyPoints.jsx';
import { Timetable } from './pages/shared/Timetable.jsx';
import { FestAdmin, FestLive, useFestLive } from './pages/fest/Fest.jsx';
import { NoticeBoard, StudyMaterials } from './pages/shared/ClassBoard.jsx';
import { CommitteeNotices, CommitteeOverview, CommitteeRanking } from './pages/committee/Overview.jsx';
import { NotificationBell, useBrowserAlerts } from './components/Notifications.jsx';
import { Users } from './pages/admin/Users.jsx';
import { Settings } from './pages/admin/Settings.jsx';
import { setSchool } from './lib/school.js';
import { ParentFees } from './pages/parent/FeesNotices.jsx';
import { ParentOverview } from './pages/parent/Overview.jsx';
import { AttCalendar } from './pages/shared/AttendanceCalendar.jsx';
import { ParentMarks } from './pages/shared/MarksReport.jsx';
import { Analysis } from './pages/student/Analysis.jsx';
import { StudentDash } from './pages/student/Dashboard.jsx';
import { DataService } from './services/dataService.js';
import { supabase } from './services/supabaseClient.js';
import { prepareAction, reducer } from './store/reducer.js';
import { attPct, buildDays } from './store/selectors.js';

const REMOTE = DataService.mode === 'supabase';

// Sidebar / tab bar per portal: [page id, icon, label key]
export const NAV = {
  admin: [['dash', 'home', 'n_dash'], ['students', 'users', 'n_students'], ['att', 'calendar', 'n_att'], ['marks', 'chart', 'n_marks'], ['tt', 'table', 'n_tt'], ['points', 'trophy', 'n_points'], ['fees', 'wallet', 'n_fees'], ['posts', 'megaphone', 'n_posts'], ['fest', 'music', 'n_fest'], ['adm', 'userPlus', 'n_adm'], ['comm', 'landmark', 'n_comm_s'], ['users', 'userCog', 'n_users'], ['settings', 'settings', 'n_settings']],
  parent: [['p_over', 'home', 'n_overview'], ['p_att', 'calendar', 'n_att'], ['p_marks', 'chart', 'n_pmarks'], ['p_notice', 'pin', 'n_notice'], ['p_tt', 'table', 'n_tt'], ['p_mat', 'book', 'n_mat'], ['p_points', 'trophy', 'n_ppoints'], ['p_fest', 'music', 'n_fest_live'], ['p_fees', 'wallet', 'n_pfees'], ['comm', 'landmark', 'n_comm_s'], ['apply', 'userPlus', 'n_apply']],
  committee: [['c_dash', 'home', 'n_overview_inst'], ['students', 'users', 'n_students'], ['fees', 'wallet', 'n_fees'], ['adm', 'userPlus', 'n_adm'], ['c_rank', 'trophy', 'n_points'], ['c_posts', 'megaphone', 'n_posts'], ['c_tt', 'table', 'n_tt'], ['c_fest', 'music', 'n_fest_live'], ['comm', 'landmark', 'n_comm_s']],
  student: [['s_dash', 'home', 'n_dash'], ['s_notice', 'pin', 'n_notice'], ['s_tt', 'table', 'n_tt'], ['s_mat', 'book', 'n_mat'], ['s_an', 'trend', 'n_analysis'], ['s_points', 'trophy', 'n_ppoints'], ['s_fest', 'music', 'n_fest_live'], ['s_att', 'calendar', 'n_att'], ['s_marks', 'chart', 'n_marks'], ['comm', 'landmark', 'n_comm_s']],
};

export const ls = {
  get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

export const longDate = (lang, s) => parseD(s).toLocaleDateString(lang === 'ml' ? 'ml-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function Splash({ text, action }) {
  return (
    <div className="min-h-screen grid place-items-center p-6 text-center">
      <div><Logo s={56} /><p className="mt-4 font-semibold text-navy-800">{text}</p>{action}</div>
    </div>
  );
}

/* Bootstraps data (and, in Supabase mode, the login session + profile). */
export function App() {
  const [lang, setLang] = useState(() => ls.get('mhib-lang', 'ml'));
  const t = makeT(lang);
  const [session, setSession] = useState(REMOTE ? undefined : null);
  const [profile, setProfile] = useState(undefined);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => { ls.set('mhib-lang', lang); document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    if (!REMOTE) return undefined;
    supabase.auth.getSession().then(({ data: d }) => setSession(d.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const load = async (p = profile) => {
    setErr(null); setData(null);
    const family = !!p && (p.role === 'parent' || p.role === 'student');
    const staff = !!p && (p.role === 'admin' || p.role === 'teacher');
    try { setData({ ...(await DataService.load({ family, staff })), notifyLocally: !REMOTE }); } catch (e) { console.error(e); setErr(e); }
  };

  useEffect(() => {
    if (!REMOTE) { load(); return; }
    if (!session) { setProfile(undefined); setData(null); return; }
    supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(({ data: p }) => {
      setProfile(p || null);
      if (p) load(p);
    });
  }, [session]);

  const signOut = () => supabase.auth.signOut();

  if (REMOTE && session === undefined) return <Splash text={t('loading')} />;
  if (REMOTE && !session) return <Login lang={lang} setLang={setLang} />;
  if (REMOTE && profile === null) return <Splash text={t('no_profile')} action={<button onClick={signOut} className="mt-4 font-semibold text-navy-600">{t('sign_out')}</button>} />;
  if (err) return <Splash text={t('load_err')} action={<button onClick={() => load()} className="mt-4 font-semibold text-navy-600">{t('retry')}</button>} />;
  if (!data) return <Splash text={t('loading')} />;

  const fixedRole = REMOTE ? (['parent', 'student', 'committee'].includes(profile.role) ? profile.role : 'admin') : null;
  return <Shell initial={data} lang={lang} setLang={setLang} fixedRole={fixedRole} profile={profile} onSignOut={signOut} />;
}

/* The portal UI: header, navigation, and the current page. */
function Shell({ initial, lang, setLang, fixedRole, profile, onSignOut }) {
  const [state, rawDispatch] = useReducer(reducer, initial);
  setSchool(state); // publish classes/subjects/fees/year/activities for this render (see lib/school.js)
  const stateRef = useRef(state);
  stateRef.current = state;
  const family = fixedRole === 'parent' || fixedRole === 'student';
  // Live updates from other devices (Supabase Realtime). Applied directly — not written back.
  useEffect(() => DataService.subscribe((a) => rawDispatch(a), { family }), []);
  useFestLive(rawDispatch, REMOTE); // SPARENZA scoreboard updates live
  const [demoRole, setDemoRole] = useState(() => ls.get('mhib-role', 'admin'));
  const role = fixedRole || demoRole;
  const [page, setPage] = useState(() => NAV[role][0][0]);
  const [sid, setSid] = useState(() => state.students[0]?.id);
  const [toastMsg, setToast] = useState(null);
  const [arm, setArm] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const toastT = useRef(null);
  const t = makeT(lang);
  const tx = makeTx(lang);

  const toast = (m) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(null), 2600); };

  // Local demo: keep a snapshot in this browser.
  useEffect(() => {
    if (REMOTE) return undefined;
    const h = setTimeout(() => DataService.save(state), 300);
    return () => clearTimeout(h);
  }, [state]);
  useEffect(() => { if (!fixedRole) ls.set('mhib-role', demoRole); }, [demoRole]);

  // Every change goes: prepare → (receipt no.) → reducer (instant UI) → DataService.apply (database).
  // On a database error the UI reloads from the server so it never shows unsaved data.
  const dispatch = async (input) => {
    if (input.type === 'RESET' && REMOTE) return null;
    let a = prepareAction(stateRef.current, input);
    try {
      if (a.type === 'PAY') a = { ...a, no: await DataService.nextReceiptNo(stateRef.current) };
      rawDispatch(a);
      await DataService.apply(a);
      return a;
    } catch (e) {
      console.error(e);
      toast(t('save_err'));
      try { rawDispatch({ type: 'LOAD', state: { ...(await DataService.load({ family, staff: role === 'admin' })), notifyLocally: !REMOTE } }); } catch (e2) { /* keep current */ }
      return null;
    }
  };

  const D = useMemo(() => {
    const byId = {};
    state.students.forEach((s) => { byId[s.id] = s; });
    const paid = new Set(state.payments.map((p) => `${p.sid}|${p.cat || 'tuition'}|${p.month}`));
    // Attendance per student per day: the daily mark (period 0) wins, otherwise the periods decide.
    const days = buildDays(state.attendance);
    const dset = new Set();
    Object.values(days.byStudent).forEach((m) => Object.keys(m).forEach((d) => dset.add(d)));
    const attStat = (id, ym) => attPct(Object.entries(days.byStudent[id] || {}).filter(([d]) => !ym || d.startsWith(ym)).map(([, v]) => v));
    return { byId, paid, days: [...dset].sort(), dayOf: (id, d) => days.byStudent[id]?.[d] || null, classDay: days.classDay, attStat, attPct: (id) => attStat(id).pct };
  }, [state]);

  const canManage = !profile || profile.role === 'admin'; // committee editing is admin-only (matches RLS)
  const me = profile?.full_name || profile?.email || (REMOTE ? null : { en: 'Class Teacher', ml: 'ക്ലാസ് ടീച്ചർ' }); // shown as "by" on points
  const canEdit = role === 'admin'; // admin & teachers; committee/parents/students are read-only
  const ctx = { state, dispatch, D, t, tx, lang, role, toast, canManage, canEdit, me };
  const familyView = role === 'parent' || role === 'student';
  const cur = D.byId[sid] ? sid : state.students[0]?.id;
  const bellSids = REMOTE ? state.students.map((s) => s.id) : cur ? [cur] : [];
  const switchRole = (r) => { setDemoRole(r); setPage(NAV[r][0][0]); window.scrollTo(0, 0); };
  const go = (p) => { setPage(p); window.scrollTo(0, 0); };
  const nav = NAV[role]
    .filter((n) => !['users', 'settings'].includes(n[0]) || canManage) // admins only
    .filter((n) => !['p_fest', 's_fest'].includes(n[0]) || state.settings.fest_live); // fest tab only while the live switch is on
  const curNav = nav.find((n) => n[0] === page) || nav[0];
  const needsChild = (role === 'parent' || role === 'student') && !['comm', 'apply', 'p_fest', 's_fest'].includes(curNav[0]);

  const P = {
    dash: <AdminDash go={go} />, students: <Students />, att: <Attendance />, marks: <Marks />, fees: <Fees />, posts: <Posts />, adm: <Admissions />, comm: <Committee />, users: <Users />, settings: <Settings />, points: <Points />, tt: <Timetable />, c_tt: <Timetable />, fest: <FestAdmin />, c_fest: <FestLive />, p_fest: <FestLive />, s_fest: <FestLive />,
    p_notice: <NoticeBoard sid={cur} />, s_notice: <NoticeBoard sid={cur} />, p_tt: <Timetable sid={cur} key={'tt' + cur} />, s_tt: <Timetable sid={cur} key={'tt' + cur} />, p_mat: <StudyMaterials sid={cur} />, s_mat: <StudyMaterials sid={cur} />,
    p_points: <MyPoints sid={cur} />, s_points: <MyPoints sid={cur} />,
    c_dash: <CommitteeOverview go={go} />, c_rank: <CommitteeRanking />, c_posts: <CommitteeNotices />,
    p_over: <ParentOverview sid={cur} go={go} />, p_att: <AttCalendar sid={cur} />, p_marks: <ParentMarks sid={cur} key={cur} />, p_fees: <ParentFees sid={cur} />,
    apply: <Card c="p-5 sm:p-6 max-w-3xl"><H>{t('app_form_t')}</H><ApplyForm /></Card>,
    s_dash: <StudentDash sid={cur} go={go} />, s_an: <Analysis sid={cur} />, s_att: <AttCalendar sid={cur} />, s_marks: <ParentMarks sid={cur} key={cur} student />,
  };

  const resetBtn = (cls) => (
    <button
      onClick={() => { if (arm) { dispatch({ type: 'RESET' }); setArm(false); toast(t('saved')); } else { setArm(true); setTimeout(() => setArm(false), 3000); } }}
      className={cls}
    >
      <Icon n="refresh" s={14} />{arm ? t('reset2') : t('reset')}
    </button>
  );

  const NavBtn = ([k, ic, lb], mobile) => (
    <button
      key={k}
      onClick={() => go(k)}
      className={mobile
        ? 'shrink-0 inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full text-sm font-semibold whitespace-nowrap ' + (curNav[0] === k ? 'bg-navy-700 text-white' : 'bg-slate-100 text-slate-600')
        : 'w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-sm font-semibold text-left transition ' + (curNav[0] === k ? 'bg-navy-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')}
    >
      <Icon n={ic} s={mobile ? 15 : 18} />{t(lb)}
    </button>
  );

  const roleLabel = profile?.role === 'teacher' ? t('r_teacher') : t('r_' + role);

  return (
    <Ctx.Provider value={ctx}>
      <AlertsWatcher sids={REMOTE && familyView ? bellSids : state.students.map((s) => s.id)} />
      <header className="lg:sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-3 justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Logo />
            <div className="min-w-0">
              <div className="font-extrabold text-navy-900 leading-tight text-[15px] sm:text-[17px]">{t('app')}</div>
              <div className="text-xs text-slate-500 truncate hidden sm:block">{t('tag')}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {familyView && <NotificationBell sids={bellSids} />}
            <LangToggle lang={lang} setLang={setLang} />
            {fixedRole ? (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-600 px-2">{profile?.full_name || roleLabel}</span>
                <button onClick={() => setPwOpen(true)} aria-label={t('change_pw')} title={t('change_pw')} className="w-10 h-10 grid place-items-center rounded-xl ring-1 ring-slate-200 text-navy-700 hover:bg-slate-50"><Icon n="key" s={16} /></button>
                <button onClick={onSignOut} className="inline-flex items-center gap-1.5 rounded-xl ring-1 ring-slate-200 px-3 min-h-[40px] text-sm font-semibold text-navy-700 hover:bg-slate-50"><Icon n="logout" s={15} />{t('sign_out')}</button>
              </div>
            ) : (
              <Seg val={role} on={switchRole} opts={[['admin', t('r_admin')], ['parent', t('r_parent')], ['student', t('r_student')], ['committee', t('r_committee')]]} />
            )}
          </div>
        </div>
      </header>
      <nav className="lg:hidden sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80 flex gap-2 overflow-x-auto noscroll px-4 py-2.5">{nav.map((n) => NavBtn(n, true))}</nav>

      <div className="max-w-[1440px] mx-auto flex">
        <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-[69px] h-[calc(100vh-69px)] p-4 border-r border-slate-200/70">
          <div className="text-xs font-bold text-slate-400 px-3 mb-2">{roleLabel}</div>
          <nav className="space-y-1">{nav.map((n) => NavBtn(n, false))}</nav>
          <div className="mt-auto rounded-xl bg-navy-50 p-3 text-xs text-navy-800">
            {REMOTE ? <div className="font-semibold">{t('connected')}</div> : (
              <><div className="font-semibold">{t('sample')}</div>{resetBtn('mt-2 inline-flex items-center gap-1.5 font-semibold text-navy-600 hover:underline min-h-[32px]')}</>
            )}
          </div>
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-6 py-5 sm:py-7">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <h1 className="text-2xl sm:text-[30px] leading-tight font-extrabold text-navy-900 text-balance">{t(curNav[2] === 'n_comm_s' ? 'n_comm' : curNav[2])}</h1>
              {((role === 'admin' && curNav[0] === 'dash') || curNav[0] === 'c_dash') && <p className="text-slate-500 mt-1">{t('intro_admin')} · {longDate(lang, TODAY)}</p>}
            </div>
            {needsChild && state.students.length > 1 && (
              <label className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-sm font-semibold text-slate-500 whitespace-nowrap">{role === 'parent' ? t('viewing') : t('r_student')}</span>
                <select className="fld sm:!w-72" value={cur} onChange={(e) => setSid(e.target.value)}>
                  {classIds().map((c) => (
                    <optgroup key={c} label={t('cls' + c)}>
                      {state.students.filter((s) => s.cls === c).sort((a, b) => a.roll - b.roll).map((s) => <option key={s.id} value={s.id}>{tx(s.name)} ({s.roll})</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="fade" key={curNav[0] + role}>
            {needsChild && !cur ? <Card c="p-6 text-center text-slate-500">{t('no_child')}</Card> : P[curNav[0]]}
          </div>
          {!REMOTE && (
            <div className="lg:hidden mt-8 text-xs text-slate-400 flex items-center justify-between gap-3 flex-wrap">
              <span>{t('sample')}</span>{resetBtn('inline-flex items-center gap-1.5 font-semibold text-navy-600 min-h-[36px]')}
            </div>
          )}
        </main>
      </div>

      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
      {toastMsg && (
        <div className="fixed top-4 sm:top-auto sm:bottom-5 left-1/2 -translate-x-1/2 z-[60] fade bg-navy-900 text-white text-sm font-semibold rounded-2xl px-5 py-3 shadow-xl flex items-center gap-2 w-max max-w-[calc(100vw-2rem)]"><Icon n="check" s={16} />{toastMsg}</div>
      )}
    </Ctx.Provider>
  );
}

// Signed-in user sets a new password for themselves (Supabase mode).
function ChangePassword({ onClose }) {
  const { t, toast } = useContext(Ctx);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (a.length < 8) return setErr(t('pw_short'));
    if (a !== b) return setErr(t('pw_mismatch'));
    setBusy(true);
    try { await changeOwnPassword(a); toast(t('pw_changed')); onClose(); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={t('change_pw')}>
      <form onSubmit={submit} className="space-y-3.5">
        <Field label={t('new_pw')}><input type="password" autoComplete="new-password" className="fld" value={a} onChange={(e) => setA(e.target.value)} /></Field>
        <Field label={t('confirm_pw')} err={err || null}><input type="password" autoComplete="new-password" className="fld" value={b} onChange={(e) => setB(e.target.value)} /></Field>
        <div className="flex gap-2 justify-end"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit" disabled={busy}>{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

// Browser/phone alerts for new notifications (only after the user allows them in the bell menu).
function AlertsWatcher({ sids }) {
  useBrowserAlerts(sids);
  return null;
}
