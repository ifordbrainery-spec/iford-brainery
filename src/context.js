// App-wide context: state, dispatch, translations, current role, toast.
import { useContext, createContext } from 'react';
import { parseD } from './lib/utils.js';

export const Ctx = createContext(null);

export const useApp = () => useContext(Ctx);

export function useFmt() {
  const { lang } = useApp();
  const loc = lang === "ml" ? "ml-IN" : "en-IN";
  return {
    loc,
    d: (s, o) => s ? parseD(s).toLocaleDateString(loc, o || { day: "numeric", month: "short", year: "numeric" }) : "—",
    m: (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, 1).toLocaleDateString(loc, { month: "short", year: "2-digit" }),
    wd: (s) => parseD(s).toLocaleDateString(loc, { weekday: "long" })
  };
}
