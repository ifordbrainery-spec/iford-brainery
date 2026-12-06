import { useEffect, useState } from 'react';
import { setSchool } from '../lib/school.js';
import { ApplyForm } from '../components/ApplyForm.jsx';
import { Icon } from '../components/Icon.jsx';
import { Btn, Card, Field, LangToggle, Logo } from '../components/ui.jsx';
import { Ctx } from '../context.js';
import { makeT, makeTx } from '../lib/i18n.js';
import { DataService } from '../services/dataService.js';
import { supabase } from '../services/supabaseClient.js';

// Shown in Supabase mode when nobody is signed in. Accounts are created by the
// admin in the Supabase dashboard (Authentication → Users) and linked to a role
// in the `profiles` table — see README.md.
export function Login({ lang, setLang }) {
  const t = makeT(lang);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [apply, setApply] = useState(false);
  const [msg, setMsg] = useState('');
  const [ready, setReady] = useState(false);
  // classes + admission year for the public admission form
  useEffect(() => { DataService.loadPublic().then((d) => { setSchool(d); setReady(true); }).catch(() => setReady(true)); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) setErr(t('signin_err'));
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
          <div className="inline-block"><Logo s={64} /></div>
          <h1 className="text-2xl font-extrabold mt-3">{t('app')}</h1>
          <p className="text-navy-100 text-sm mt-1">{t('tag')}</p>
        </div>
        <Card c="p-6">
          <h2 className="font-bold text-navy-900 mb-4">{t('login_t')}</h2>
          <form onSubmit={submit} className="space-y-3.5">
            <Field label={t('email')}><input type="email" autoComplete="email" className="fld" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label={t('password')} err={err || null}><input type="password" autoComplete="current-password" className="fld" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
            <Btn type="submit" c="w-full" disabled={busy}>{t('sign_in')}</Btn>
          </form>
        </Card>
        <button onClick={() => setApply(!apply)} className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 text-white font-semibold min-h-[48px] hover:bg-white/15">
          <Icon n="userPlus" s={18} />{t('n_apply')}
        </button>
      </div>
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
