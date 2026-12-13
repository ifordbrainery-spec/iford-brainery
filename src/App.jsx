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
import { Teachers } from './pages/admin/Teachers.jsx';
import { UsersService } from './services/usersService.js';
import { NoticeBoard, StudyMaterials } from './pages/shared/ClassBoard.jsx';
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
import { forgetStoredSession, storedSession, supabase } from './services/supabaseClient.js';
import { getStatus, isNetworkError, kv, loadQueue, queued, setActor, setStatus } from './services/offline.js';
import { SyncStatus } from './components/SyncStatus.jsx';
import { APP_VERSION, BUILD_NOTE } from './version.js';
import { prepareAction, reducer } from './store/reducer.js';
import { attPct, buildDays } from './store/selectors.js';
import { isHoliday } from './lib/utils.js';

const REMOTE = DataService.mode === 'supabase';

// Sidebar / tab bar per portal: [page id, icon, label key]
export const NAV = {
  admin: [['dash', 'home', 'n_dash'], ['students', 'users', 'n_students'], ['att', 'calendar', 'n_att'], ['marks', 'chart', 'n_marks'], ['tt', 'table', 'n_tt'], ['points', 'trophy', 'n_points'], ['fees', 'wallet', 'n_fees'], ['posts', 'megaphone', 'n_posts'], ['fest', 'music', 'n_fest'], ['adm', 'userPlus', 'n_adm'], ['teachers', 'cap', 'n_teachers'], ['users', 'userCog', 'n_users'], ['settings', 'settings', 'n_settings']],
  parent: [['p_over', 'home', 'n_overview'], ['p_att', 'calendar', 'n_att'], ['p_marks', 'chart', 'n_pmarks'], ['p_notice', 'pin', 'n_notice'], ['p_tt', 'table', 'n_tt'], ['p_mat', 'book', 'n_mat'], ['p_points', 'trophy', 'n_ppoints'], ['p_fest', 'music', 'n_fest_live'], ['p_fees', 'wallet', 'n_pfees'], ['apply', 'userPlus', 'n_apply']],
  student: [['s_dash', 'home', 'n_dash'], ['s_notice', 'pin', 'n_notice'], ['s_tt', 'table', 'n_tt'], ['s_mat', 'book', 'n_mat'], ['s_an', 'trend', 'n_analysis'], ['s_points', 'trophy', 'n_ppoints'], ['s_fest', 'music', 'n_fest_live'], ['s_att', 'calendar', 'n_att'], ['s_marks', 'chart', 'n_marks']],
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

// give up waiting after ms (the app then opens from the copy saved on this device)
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), ms))]);
const ROLES4 = ['admin', 'teacher', 'parent', 'student'];

/* Bootstraps data (and, in Supabase mode, the login session + profile).
   Offline-first (Supabase mode):
   • the session saved on this device is used when the server can't be reached — no logout offline;
   • the profile and all data are kept on this device (IndexedDB) after every load and change; the app opens
     from that copy at once and then refreshes from Supabase in the background when online;
   • an offline-only login (password checked against this device) opens the same copy. */
export function App() {
  const [lang, setLang] = useState(() => ls.get('mhib-lang', 'ml'));
  const t = makeT(lang);
  const [session, setSession] = useState(REMOTE ? undefined : null);
  const [profile, setProfile] = useState(undefined);
  const [data, setData] = useState(null);
  const [fresh, setFresh] = useState(null); // newer data from Supabase for the running app
  const [err, setErr] = useState(null);
  const lastWrite = useRef(0);

  useEffect(() => { ls.set('mhib-lang', lang); document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    if (!REMOTE) return undefined;
    let alive = true;
    (async () => {
      await loadQueue();
      let s = null;
      try { s = (await withTimeout(supabase.auth.getSession(), 8000)).data.session; } catch (e) { /* offline */ }
      if (!s) s = storedSession() || (await kv.get('offline-session')) || null; // keep the person signed in offline
      if (alive) setSession(s);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      if (s) { setSession((old) => (old?.user?.id === s.user.id && !old.offline ? old : s)); kv.del('offline-session'); return; }
      if (e === 'SIGNED_OUT') setSession(null);
      // no session for another reason (e.g. the token couldn't be refreshed offline): keep the saved one
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const keyOf = (p) => 'snap:' + p.id;
  // Load fresh data from Supabase (after sending anything waiting). Resolves with the data, or null.
  const fetchFresh = async (p) => {
    const family = p.role === 'parent' || p.role === 'student';
    const staff = p.role === 'admin' || p.role === 'teacher';
    try { await DataService.flush(); } catch (e) { /* stays queued */ }
    await loadQueue();
    if (queued().length) return null; // changes still waiting: the copy on this device is newer
    const started = Date.now();
    const d = await withTimeout(DataService.load({ family, staff }), 30000);
    if (lastWrite.current > started) return null; // something changed meanwhile: keep the screen as it is
    setStatus({ online: true });
    kv.set(keyOf(p), { at: new Date().toISOString(), state: d });
    return { ...d, notifyLocally: !REMOTE };
  };

  const load = async (p = profile) => {
    setErr(null); setData(null);
    if (!REMOTE) {
      try { setData({ ...(await DataService.load({})), notifyLocally: true }); } catch (e) { console.error(e); setErr(e); }
      return;
    }
    const snap = await kv.get(keyOf(p));
    if (snap?.state) {
      setData({ ...snap.state, notifyLocally: false }); // open at once from this device …
      fetchFresh(p).then((d) => d && setFresh(d)).catch((e) => { if (isNetworkError(e) || /timed out/.test(e.message)) setStatus({ online: false }); else console.error(e); });
      return;
    }
    try { // … or, the very first time, from Supabase
      const d = await fetchFresh(p);
      if (d) setData(d);
      else throw new Error('waiting');
    } catch (e) {
      console.error(e);
      setErr(isNetworkError(e) || /timed out/.test(e.message) ? 'offline' : e);
    }
  };

  useEffect(() => {
    if (!REMOTE) { load(); return; }
    if (!session) { setProfile(undefined); setData(null); setActor(null); return; }
    const uid = session.user.id;
    setActor(uid);
    let alive = true;
    (async () => {
      const cached = await kv.get('profile:' + uid);
      let p; let net = false;
      if (session.offline) net = true;
      else {
        try {
          const r = await withTimeout(supabase.from('profiles').select('*').eq('id', uid).maybeSingle(), 12000);
          if (r.error) { if (isNetworkError(r.error)) net = true; else throw r.error; } else p = r.data;
        } catch (e) { net = true; }
      }
      if (net) { p = cached; setStatus({ online: false }); } else if (p) kv.set('profile:' + uid, p);
      if (!alive) return;
      const ok = p && ROLES4.includes(p.role); // the four roles; anything else gets no access
      setProfile(ok ? p : net ? 'offline' : null);
      if (ok && (!profile || profile === 'offline' || profile.id !== p.id || !data)) load(p);
    })();
    return () => { alive = false; };
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = async () => {
    try { await withTimeout(supabase.auth.signOut({ scope: 'local' }), 5000); } catch (e) { /* offline */ }
    forgetStoredSession();
    await kv.del('offline-session');
    setSession(null);
  };
  const offlineLogin = async (user) => {
    const s = { user, offline: true };
    await kv.set('offline-session', s);
    setSession(s);
  };
  const refresh = () => { if (profile && profile !== 'offline') fetchFresh(profile).then((d) => d && setFresh(d)).catch(() => {}); };

  if (REMOTE && session === undefined) return <Splash text={t('loading')} />;
  if (REMOTE && !session) return <Login lang={lang} setLang={setLang} onOfflineLogin={offlineLogin} />;
  if (REMOTE && profile === 'offline') return <Splash text={t('first_online')} action={<div className="flex gap-4 justify-center"><button onClick={() => setSession({ ...session })} className="mt-4 font-semibold text-navy-600">{t('retry')}</button><button onClick={signOut} className="mt-4 font-semibold text-slate-500">{t('sign_out')}</button></div>} />;
  if (REMOTE && profile === null) return <Splash text={t('no_profile')} action={<button onClick={signOut} className="mt-4 font-semibold text-navy-600">{t('sign_out')}</button>} />;
  if (err) return <Splash text={err === 'offline' ? t('first_online') : t('load_err')} action={<button onClick={() => load()} className="mt-4 font-semibold text-navy-600">{t('retry')}</button>} />;
  if (!data || (REMOTE && !profile)) return <Splash text={t('loading')} />;

  const fixedRole = REMOTE ? (['parent', 'student'].includes(profile.role) ? profile.role : 'admin') : null;
  return <Shell initial={data} fresh={fresh} onWrite={() => { lastWrite.current = Date.now(); }} onSynced={refresh} session={session} lang={lang} setLang={setLang} fixedRole={fixedRole} profile={profile} onSignOut={signOut} />;
}

/* The portal UI: header, navigation, and the current page. */
const VIEW_ROLES = ['admin', 'teacher', 'parent', 'student'];

// What one person may see: a teacher's assigned classes, or a parent/student account's children.
function scopeState(state, { classes, sids }) {
  if (!classes && !sids) return state;
  return {
    ...state,
    classes: classes ? (state.classes || []).filter((c) => classes.includes(c.id)) : state.classes,
    students: state.students.filter((s) => (!classes || classes.includes(s.cls)) && (!sids || sids.includes(s.id))),
  };
}
const nonEmpty = (l) => (Array.isArray(l) && l.length ? l : null);

function Shell({ initial, fresh, onWrite, onSynced, session, lang, setLang, fixedRole, profile, onSignOut }) {
  const [fullState, rawDispatch] = useReducer(reducer, initial);
  const stateRef = useRef(fullState);
  stateRef.current = fullState;
  // newer data from Supabase (background refresh / after a sync)
  useEffect(() => { if (fresh) rawDispatch({ type: 'LOAD', state: fresh }); }, [fresh]);
  // keep a copy of everything on this device (opens offline next time)
  useEffect(() => {
    if (!REMOTE || !profile?.id) return undefined;
    const h = setTimeout(() => kv.set('snap:' + profile.id, { at: new Date().toISOString(), state: fullState }), 700);
    return () => clearTimeout(h);
  }, [fullState]); // eslint-disable-line react-hooks/exhaustive-deps
  const [outOpen, setOutOpen] = useState(false); // sign out with changes still waiting?
  const family = fixedRole === 'parent' || fixedRole === 'student';
  // Live updates from other devices (Supabase Realtime). Applied directly — not written back.
  useEffect(() => DataService.subscribe((a) => rawDispatch(a), { family }), []);
  useFestLive(rawDispatch, REMOTE); // SPARENZA scoreboard updates live
  // ── "View portal as" (admins only): preview the teacher / parent / student portal without signing out.
  // In the sample-data version everyone is the admin.
  const realAdmin = !REMOTE || profile?.role === 'admin';
  const [viewAs, setViewAs] = useState(() => {
    const r = REMOTE ? 'admin' : ls.get('mhib-role', 'admin');
    return { role: VIEW_ROLES.includes(r) ? r : 'admin', id: null };
  });
  const [accounts, setAccounts] = useState(null); // logins to pick from while previewing
  useEffect(() => {
    if (!realAdmin || viewAs.role === 'admin' || accounts) return;
    UsersService.list().then(setAccounts).catch(() => setAccounts([]));
  }, [viewAs.role]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewRole = realAdmin ? viewAs.role : profile.role === 'teacher' ? 'teacher' : fixedRole; // admin|teacher|parent|student
  const previewing = realAdmin && viewRole !== 'admin';
  const account = previewing && viewAs.id ? (accounts || []).find((u) => u.id === viewAs.id) || null : null;
  const teacherProfile = viewRole === 'teacher' ? (realAdmin ? account : profile) : null;
  const scope = {
    classes: nonEmpty(teacherProfile?.assigned_classes),
    subjects: nonEmpty(teacherProfile?.assigned_subjects),
    sids: (viewRole === 'parent' || viewRole === 'student') && account ? nonEmpty(account.student_ids) : null,
  };
  const state = useMemo(() => scopeState(fullState, scope), [fullState, (scope.classes || []).join(), (scope.sids || []).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  setSchool(state); // publish classes/subjects/fees/year/activities for this render (see lib/school.js)
  const role = viewRole === 'teacher' ? 'admin' : viewRole; // teachers use the staff portal (admin-only pages hidden)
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
  useEffect(() => { if (!REMOTE) ls.set('mhib-role', viewAs.role); }, [viewAs.role]);

  // Every change goes: prepare → (receipt no.) → reducer (instant UI) → DataService.apply (database).
  // On a database error the UI reloads from the server so it never shows unsaved data.
  const dispatch = async (input) => {
    if (input.type === 'RESET' && REMOTE) return null;
    let a = prepareAction(stateRef.current, input);
    try {
      if (a.type === 'FEE_PAY_BULK') { // one receipt number per student, in order
        const st0 = stateRef.current;
        const pays = [];
        for (let i = 0; i < a.pays.length; i++) pays.push({ ...a.pays[i], no: a.pays[i].no || await DataService.nextReceiptNo({ ...st0, seq: st0.seq + i }) });
        a = { ...a, pays };
      }
      if (a.type === 'FEE_PAY_SAVE' && !a.p.no && !(stateRef.current.feePays || []).some((p) => p.id === a.p.id)) a = { ...a, p: { ...a.p, no: await DataService.nextReceiptNo(stateRef.current) } };
      rawDispatch(a);
      onWrite?.();
      await DataService.apply(a); // offline: kept in the sync queue (resolves { queued: true })
      return a;
    } catch (e) {
      console.error(e);
      toast(t('save_err'));
      try { rawDispatch({ type: 'LOAD', state: { ...(await DataService.load({ family, staff: role === 'admin' })), notifyLocally: !REMOTE } }); } catch (e2) { /* offline: keep current */ }
      return null;
    }
  };

  const D = useMemo(() => {
    const byId = {};
    state.students.forEach((s) => { byId[s.id] = s; });
    // Attendance per student per day: the daily mark (period 0) wins, otherwise the periods decide.
    const days = buildDays(state.attendance);
    const dset = new Set();
    Object.values(days.byStudent).forEach((m) => Object.keys(m).forEach((d) => dset.add(d)));
    const attStat = (id, ym) => attPct(Object.entries(days.byStudent[id] || {}).filter(([d]) => !ym || d.startsWith(ym)).map(([, v]) => v));
    return { byId, days: [...dset].filter((d) => !isHoliday(d)).sort(), // school days: Saturday – Thursday (Friday is the weekly holiday)
      dayOf: (id, d) => days.byStudent[id]?.[d] || null, classDay: days.classDay, attStat, attPct: (id) => attStat(id).pct };
  }, [state]);

  const canManage = realAdmin && viewRole === 'admin'; // users, teachers, settings: admins only (matches RLS)
  const me = (previewing && teacherProfile?.full_name) || profile?.full_name || profile?.email || (REMOTE ? null : { en: 'Class Teacher', ml: 'ക്ലാസ് ടീച്ചർ' }); // shown as "by" on points
  const canEdit = role === 'admin'; // admin & teachers; parents/students are read-only
  const ctx = { state, dispatch, D, t, tx, lang, role, toast, canManage, canEdit, me, scope, viewRole };
  const familyView = role === 'parent' || role === 'student';
  const cur = D.byId[sid] ? sid : state.students[0]?.id;
  const bellSids = REMOTE ? state.students.map((s) => s.id) : cur ? [cur] : [];
  const switchView = (r, id = null) => {
    setViewAs({ role: r, id });
    setPage(NAV[r === 'teacher' ? 'admin' : r][0][0]);
    const acc = id && (accounts || []).find((u) => u.id === id);
    if (acc?.student_ids?.length) setSid(acc.student_ids[0]);
    window.scrollTo(0, 0);
  };
  const pickable = viewRole === 'teacher' ? (accounts || []).filter((u) => u.role === 'teacher')
    : (viewRole === 'parent' || viewRole === 'student') ? (accounts || []).filter((u) => u.role === viewRole) : null;
  const go = (p) => { setPage(p); window.scrollTo(0, 0); };
  const nav = NAV[role]
    .filter((n) => !['users', 'settings', 'teachers'].includes(n[0]) || canManage) // admins only
    .filter((n) => !['p_fest', 's_fest'].includes(n[0]) || state.settings.fest_live); // fest tab only while the live switch is on
  const curNav = nav.find((n) => n[0] === page) || nav[0];
  const needsChild = (role === 'parent' || role === 'student') && !['apply', 'p_fest', 's_fest'].includes(curNav[0]);

  const P = {
    dash: <AdminDash go={go} />, students: <Students />, att: <Attendance />, marks: <Marks />, fees: <Fees />, posts: <Posts />, adm: <Admissions />, users: <Users />, teachers: <Teachers />, settings: <Settings />, points: <Points />, tt: <Timetable />, fest: <FestAdmin />, p_fest: <FestLive />, s_fest: <FestLive />,
    p_notice: <NoticeBoard sid={cur} />, s_notice: <NoticeBoard sid={cur} />, p_tt: <Timetable sid={cur} key={'tt' + cur} />, s_tt: <Timetable sid={cur} key={'tt' + cur} />, p_mat: <StudyMaterials sid={cur} />, s_mat: <StudyMaterials sid={cur} />,
    p_points: <MyPoints sid={cur} />, s_points: <MyPoints sid={cur} />,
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

  const roleLabel = viewRole === 'teacher' ? t('r_teacher') : viewRole === 'admin' && REMOTE ? t('r_admin_only') : t('r_' + role);
  const viewName = (u) => `${u.full_name || u.email}${u.role === 'teacher' && u.assigned_classes?.length ? ` (${u.assigned_classes.map((c) => t('cls' + c)).join(', ')})` : ''}`;
  const viewOpts = [['admin', t('view_admin')], ['teacher', t('r_teacher')], ['parent', t('r_parent')], ['student', t('r_student')]];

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
            {realAdmin && (
              <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                <span className="text-xs font-bold text-slate-500 whitespace-nowrap">{t('view_as')}</span>
                <Seg val={viewRole} on={(r) => switchView(r)} opts={viewOpts} />
                {pickable && (
                  <select className="fld !w-auto !min-h-[40px] !py-1.5 text-sm max-w-[15rem]" aria-label={t('view_as_account')} value={viewAs.id || ''} onChange={(e) => switchView(viewRole, e.target.value || null)}>
                    <option value="">{viewRole === 'teacher' ? t('any_teacher') : t('any_account')}</option>
                    {pickable.map((u) => <option key={u.id} value={u.id}>{viewName(u)}</option>)}
                  </select>
                )}
              </div>
            )}
            {REMOTE && <SyncStatus onSynced={onSynced} email={session?.user?.email || profile?.email} />}
            {REMOTE && (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-600 px-2">{profile?.full_name || roleLabel}</span>
                <button onClick={() => setPwOpen(true)} aria-label={t('change_pw')} title={t('change_pw')} className="w-10 h-10 grid place-items-center rounded-xl ring-1 ring-slate-200 text-navy-700 hover:bg-slate-50"><Icon n="key" s={16} /></button>
                <button onClick={() => (getStatus().pending ? setOutOpen(true) : onSignOut())} className="inline-flex items-center gap-1.5 rounded-xl ring-1 ring-slate-200 px-3 min-h-[40px] text-sm font-semibold text-navy-700 hover:bg-slate-50"><Icon n="logout" s={15} />{t('sign_out')}</button>
              </div>
            )}
          </div>
        </div>
      </header>
      {previewing && (
        <button onClick={() => switchView('admin')} className="w-full bg-amber-400 hover:bg-amber-300 text-amber-950 text-sm font-semibold px-4 py-2.5 flex items-center justify-center gap-2 text-center">
          <Icon n="eye" s={16} />
          <span>{t('previewing_as').replace('{role}', t(viewRole === 'admin' ? 'r_admin' : 'r_' + viewRole) + (account ? ` · ${account.full_name || account.email}` : ''))} — <u>{t('return_admin')}</u></span>
        </button>
      )}
      <nav className="lg:hidden sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80 flex gap-2 overflow-x-auto noscroll px-4 py-2.5">{nav.map((n) => NavBtn(n, true))}</nav>

      <div className="max-w-[1440px] mx-auto flex">
        <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-[69px] h-[calc(100vh-69px)] p-4 border-r border-slate-200/70">
          <div className="text-xs font-bold text-slate-400 px-3 mb-2">{roleLabel}</div>
          <nav className="space-y-1">{nav.map((n) => NavBtn(n, false))}</nav>
          <div className="mt-auto rounded-xl bg-navy-50 p-3 text-xs text-navy-800">
            {REMOTE ? <div className="font-semibold">{t('connected')} · {t('offline_ready')}</div> : (
              <><div className="font-semibold">{t('sample')}</div>{resetBtn('mt-2 inline-flex items-center gap-1.5 font-semibold text-navy-600 hover:underline min-h-[32px]')}</>
            )}
            <div className="mt-1 text-[11px] text-navy-500" data-version={APP_VERSION}>{t('app_version')} {APP_VERSION} · {BUILD_NOTE}</div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-6 py-5 sm:py-7">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <h1 className="text-2xl sm:text-[30px] leading-tight font-extrabold text-navy-900 text-balance">{t(curNav[2])}</h1>
              {role === 'admin' && curNav[0] === 'dash' && <p className="text-slate-500 mt-1">{t('intro_admin')} · {longDate(lang, TODAY)}</p>}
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
          <div className="lg:hidden mt-6 text-[11px] text-slate-400 text-center">{t('app_version')} {APP_VERSION} · {BUILD_NOTE}</div>
        </main>
      </div>

      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
      {outOpen && (
        <Modal open onClose={() => setOutOpen(false)} title={t('sign_out')}>
          <p className="text-[15px] font-semibold text-navy-900">{t('signout_pending').replace('{n}', getStatus().pending)}</p>
          <p className="text-sm text-slate-500 mt-2">{t('signout_pending_help')}</p>
          <div className="flex justify-end gap-2 mt-5"><Btn kind="ghost" on={() => setOutOpen(false)}>{t('cancel')}</Btn><Btn kind="delete" on={() => { setOutOpen(false); onSignOut(); }}>{t('sign_out')}</Btn></div>
        </Modal>
      )}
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
    if (a.length < 6) return setErr(t('ue_short_password'));
    if (a !== b) return setErr(t('pw_mismatch'));
    setBusy(true);
    try { await changeOwnPassword(a); toast(t('pw_changed')); onClose(); } catch (e2) { setErr(isNetworkError(e2) ? t('needs_internet') : e2.message); }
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
