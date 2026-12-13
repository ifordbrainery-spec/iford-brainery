import { useEffect, useState } from 'react';
import { setSchool } from '../lib/school.js';
import { ApplyForm } from '../components/ApplyForm.jsx';
import { Icon } from '../components/Icon.jsx';
import { Btn, Card, Field, LangToggle, Logo } from '../components/ui.jsx';
import { Ctx } from '../context.js';
import { makeT, makeTx } from '../lib/i18n.js';
import { DataService } from '../services/dataService.js';
import { supabase } from '../services/supabaseClient.js';
import { checkOfflineLogin, isNetworkError, rememberLogin } from '../services/offline.js';
import { loginEmail } from '../services/usersService.js';
import { APP_VERSION, BUILD_NOTE } from '../version.js';
import { FestScoreboard } from './fest/FestScoreboard.jsx';

// Shown in Supabase mode when nobody is signed in. Accounts are made by the admin inside the app
// (Teachers, Users & logins). Sign in with a login ID ("rasheed") or an email address.
// Offline: someone who signed in on this device before can sign in again without internet — the password is
// checked against a salted hash kept on this device (src/services/offline.js), and the app opens with the data
// saved here. Changes are sent once they sign in online again.
export function Login({ lang, setLang, onOfflineLogin }) {
  const t = makeT(lang);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [apply, setApply] = useState(false);
  const [msg, setMsg] = useState('');
  const [ready, setReady] = useState(false);
  const [pub, setPub] = useState(null); // classes + settings (public)
  const [showFest, setShowFest] = useState(false);
  // classes + admission year for the public admission form; settings.fest_live for the scoreboard
  useEffect(() => { DataService.loadPublic().then((d) => { setSchool(d); setPub(d); setReady(true); }).catch(() => setReady(true)); }, []);
  const festLive = !!pub?.settings?.fest_live;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const login = loginEmail(email);
    let netErr = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!netErr) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({ email: login, password: pw });
        if (!error) { if (data?.user) rememberLogin(login, pw, data.user); setBusy(false); return; }
        netErr = isNetworkError(error);
      } catch (x) { netErr = isNetworkError(x); }
    }
    if (netErr) { // no internet: was this person signed in on this device before?
      const u = await checkOfflineLogin(login, pw);
      setBusy(false);
      if (u) { onOfflineLogin?.(u); return; }
      setErr(u === false ? t('signin_err') : t('offline_no_login'));
      return;
    }
    setBusy(false);
    setErr(t('signin_err'));
  };

  // Public admission form: writes straight to the `applicants` table (allowed for anonymous users by RLS).
  const publicCtx = {
    t, tx: makeTx(lang), lang, role: 'public',
    toast: setMsg,
    dispatch: async (a) => { try { await DataService.apply(a); return a; } catch (e2) { console.error(e2); setMsg(t('save_err')); return null; } },
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-navy-800 to-navy-600 px-4 py-8 sm:py-14">
      <div className="max-w-md mx-auto">
        <div className="flex justify-end mb-6"><LangToggle lang={lang} setLang={setLang} /></div>
        <div className="text-center text-white mb-6">
          <div className="inline-block drop-shadow-xl"><Logo s={96} /></div>
          <h1 className="text-2xl font-extrabold mt-3">{t('app')}</h1>
          <p className="text-navy-100 text-sm mt-1">{t('tag')}</p>
        </div>
        <Card c="p-6">
          <h2 className="font-bold text-navy-900 mb-4">{t('login_t')}</h2>
          <form onSubmit={submit} className="space-y-3.5">
            <Field label={t('login_id_or_email')}><input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} className="fld" value={email} onChange={(e) => setEmail(e.target.value)} required aria-label={t('login_id_or_email')} /></Field>
            <Field label={t('password')} err={err || null}><input type="password" autoComplete="current-password" className="fld" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
            <Btn type="submit" c="w-full" disabled={busy}>{t('sign_in')}</Btn>
          </form>
        </Card>
        {festLive && (
          <button onClick={() => { setShowFest(!showFest); setApply(false); }} aria-expanded={showFest} className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 text-amber-950 font-bold min-h-[52px] hover:bg-amber-300">
            <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" /><Icon n="trophy" s={18} />{t('public_fest_btn')}
          </button>
        )}
        <button onClick={() => { setApply(!apply); setShowFest(false); }} className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 text-white font-semibold min-h-[48px] hover:bg-white/15">
          <Icon n="userPlus" s={18} />{t('n_apply')}
        </button>
        <p className="mt-6 text-center text-[11px] text-navy-200" data-version={APP_VERSION}>{t('app_version')} {APP_VERSION} · {BUILD_NOTE}</p>
      </div>
      {showFest && festLive && <PublicFest lang={lang} settings={pub.settings} />}
      {apply && ready && (
        <div className="max-w-3xl mx-auto mt-6">
          <Ctx.Provider value={publicCtx}>
            <Card c="p-5 sm:p-6"><h2 className="font-bold text-navy-900 mb-4">{t('app_form_t')}</h2><ApplyForm /></Card>
          </Ctx.Provider>
          {msg && <p className="text-center text-white text-sm mt-3">{msg}</p>}
        </div>
      )}
    </div>
  );
}

// Public live scoreboard (no login): reads the fest tables, which are open to everyone only while
// the live switch is on, and refreshes when results change.
function PublicFest({ lang, settings }) {
  const t = makeT(lang);
  const [fest, setFest] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => DataService.loadFest().then((f) => { if (alive) setFest(f); }).catch(() => {});
    load();
    const stop = DataService.subscribeFest(load);
    const poll = setInterval(load, 60000); // in case realtime is off
    return () => { alive = false; stop(); clearInterval(poll); };
  }, []);
  const ctx = { state: { fest, settings, students: [] }, t, tx: makeTx(lang), lang, role: 'public', canEdit: false, toast: () => {}, dispatch: async () => null };
  return (
    <div className="max-w-6xl mx-auto mt-6 rounded-3xl bg-slate-50 p-3 sm:p-5">
      <Ctx.Provider value={ctx}>
        {fest ? <FestScoreboard /> : <Card c="p-6 text-center text-slate-500">{t('loading')}</Card>}
      </Ctx.Provider>
    </div>
  );
}
