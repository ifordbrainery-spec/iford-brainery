// Small shared UI pieces: badges, cards, buttons, modal, form field, avatar, logo.
import { useEffect } from 'react';
import { Icon } from './Icon.jsx';
import { useApp } from '../context.js';
import { clamp, waLink } from '../lib/utils.js';

export const BADGE = { green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", red: "bg-rose-50 text-rose-700 ring-rose-600/20", yellow: "bg-amber-50 text-amber-800 ring-amber-500/30", blue: "bg-navy-50 text-navy-700 ring-navy-500/20", gray: "bg-slate-100 text-slate-600 ring-slate-400/25", violet: "bg-violet-50 text-violet-700 ring-violet-600/20" };

export const STC = { P: "green", A: "red", L: "yellow", E: "blue", paid: "green", pending: "red", overdue: "red", upcoming: "gray", na: "gray", applied: "blue", interview: "yellow", admitted: "green", waiting: "gray" };

export const STK = { P: "present", A: "absent", L: "late", E: "leave", applied: "st_applied", interview: "st_interview", admitted: "st_admitted", waiting: "st_waiting" };

export const Badge = ({ k = "gray", children }) => (
  <span className={"inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap " + BADGE[k]}>
    {children}
  </span>
);

export const SBadge = ({ st }) => {
  const { t } = useApp();
  return (<Badge k={STC[st] || "gray"}>{t(STK[st] || st)}</Badge>);
};

export const Card = ({ children, c = "" }) => (
  <section className={"bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(20,26,69,.05)] " + c}>
    {children}
  </section>
);

export const H = ({ children, right }) => (
  <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
    <h3 className="font-bold text-navy-900 text-[17px]">{children}</h3>
    {right}
  </div>
);

export const AV = ["#36429c", "#0f766e", "#9d174d", "#b45309", "#1d4ed8", "#6d28d9", "#047857", "#be123c"];

export const Avatar = ({ name, photo, size = 40 }) => {
  const en = (name && typeof name === "object" ? name.en : name) || "?";
  const ini = en.replace(/^(Dr|Prof|Adv)\.\s*/, "").split(/[\s.]+/).filter((w) => /^[A-Za-z]/.test(w)).slice(-2).map((w) => w[0]).join("").toUpperCase();
  const col = AV[[...en].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
  return photo ? (
    <img src={photo} alt="" className="rounded-full object-cover shrink-0 ring-2 ring-white" style={{ width: size, height: size }} />
  ) : (
    <div className="rounded-full grid place-items-center text-white font-bold shrink-0 ring-2 ring-white" style={{ width: size, height: size, background: `linear-gradient(140deg,${col},#141a45)`, fontSize: Math.round(size * 0.36) }}>
      {ini}
    </div>
  );
};

// Escape closes the top-most dialog
function useEscape(onClose) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
}
const ModalBox = ({ onClose, title, children, wide }) => { useEscape(onClose); return (
  <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-navy-900/50 sm:p-4" onClick={onClose}>
    <div role="dialog" aria-modal="true" className={"fade bg-white w-full rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col " + (wide ? "sm:max-w-3xl" : "sm:max-w-lg")} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
        <h3 className="font-bold text-lg text-navy-900">{title}</h3>
        <button className="w-11 h-11 -m-2 grid place-items-center rounded-xl hover:bg-slate-100" onClick={onClose} aria-label="Close">
          <Icon n="x" />
        </button>
      </div>
      <div className="overflow-y-auto p-5">{children}</div>
    </div>
  </div>
); };
export const Modal = ({ open, ...p }) => (open ? <ModalBox {...p} /> : null);

export const Seg = ({ opts, val, on }) => (
  <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1 max-w-full overflow-x-auto noscroll">
    {opts.map((o) => (
        <button key={o[0]} onClick={() => on(o[0])} className={"px-3 min-h-[36px] rounded-lg text-sm font-semibold transition whitespace-nowrap " + (val === o[0] ? "bg-white text-navy-800 shadow-sm" : "text-slate-500 hover:text-slate-800")}>
          {o[1]}
        </button>
      ))}
  </div>
);

export const Btn = ({ children, on, kind = "primary", c = "", type = "button", disabled }) => (
  <button type={type} disabled={disabled} onClick={on} className={"inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-[44px] text-sm font-semibold transition disabled:opacity-40 " + { primary: "bg-navy-700 text-white hover:bg-navy-800", ghost: "bg-white text-navy-800 ring-1 ring-slate-200 hover:bg-slate-50", wa: "bg-[#128c4a] text-white hover:bg-[#0e7a40]", danger: "bg-white text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50" }[kind] + " " + c}>
    {children}
  </button>
);

export const WaBtn = ({ phone, text, label, small }) => (
  <a href={waLink(phone, text)} target="_blank" rel="noopener" className={"inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#128c4a] text-white font-semibold hover:bg-[#0e7a40] whitespace-nowrap " + (small ? "px-3 min-h-[36px] text-xs" : "px-4 min-h-[44px] text-sm")}>
    <Icon n="msg" s={small ? 14 : 16} />
    {label}
  </a>
);

export const Field = ({ label, children, err }) => (
  <label className="block">
    <span className="block text-sm font-semibold text-slate-700 mb-1.5">{label}</span>
    {children}
    {err && (<span className="block text-xs text-rose-600 mt-1">{err}</span>)}
  </label>
);

export const Meter = ({ pct, color = "#36429c", h = 8 }) => (
  <div className="w-full rounded-full bg-slate-100 overflow-hidden" style={{ height: h }}>
    <div className="h-full rounded-full" style={{ width: clamp(pct || 0, 0, 100) + "%", background: color }} />
  </div>
);

export const Stat = ({ icon, label, value, sub, children }) => (
  <Card c="p-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm text-slate-500 font-medium">{label}</div>
        <div className="mt-1 text-[30px] leading-tight font-extrabold text-navy-900 tracking-tight">
          {value}
        </div>
        {sub && (<div className="mt-1 text-sm text-slate-500">{sub}</div>)}
      </div>
      <div className="w-11 h-11 rounded-xl bg-navy-50 text-navy-600 grid place-items-center shrink-0">
        <Icon n={icon} s={20} />
      </div>
    </div>
    {children}
  </Card>
);

export const LangToggle = ({ lang, setLang }) => (
  <div className="inline-flex rounded-xl bg-slate-100 p-1" role="group" aria-label="Language">
    {[["ml", "മലയാളം"], ["en", "EN"]].map(([k, l]) => (
        <button key={k} onClick={() => setLang(k)} className={"px-3 min-h-[36px] rounded-lg text-sm font-bold " + (lang === k ? "bg-navy-700 text-white" : "text-slate-500")}>
          {l}
        </button>
      ))}
  </div>
);

export const Empty = () => {
  const { t } = useApp();
  return (<div className="text-sm text-slate-400 py-6 text-center">{t("none")}</div>);
};

export function Logo({ s = 42 }) {
  return (
    <svg width={s} height={s} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="#1e2761" />
      <circle cx="24" cy="13" r="4.5" fill="#ffd166" />
      <path d="M15 14.5 6 11M33 14.5 42 11M15 10.5 8 6M33 10.5 40 6" stroke="#ffd166" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
      <path d="M19 19h10l-1.5 4h-7z" fill="#fff" />
      <path d="M20.5 23h7L30 40H18z" fill="#fff" />
      <path d="M14 40h20" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22.5 28h3v4h-3z" fill="#1e2761" />
    </svg>
  );
}
