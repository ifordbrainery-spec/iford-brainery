import { Icon } from './Icon.jsx';
import { Badge, Empty } from './ui.jsx';
import { useApp, useFmt } from '../context.js';
import { TODAY } from '../lib/utils.js';

export function PostList({ posts, canDel, sid }) {
  const { state, dispatch, t, tx } = useApp();
  const f = useFmt();
  if (!posts.length) return (<Empty />);
  const ic = { homework: "book", notice: "megaphone", material: "file" };
  const col = { homework: "bg-navy-50 text-navy-600", notice: "bg-amber-50 text-amber-700", material: "bg-teal-50 text-teal-700" };
  return (
    <ul className="space-y-3">
      {posts.map((p) => {
          const done = sid && state.done[sid + "|" + p.id];
          return (
            <li key={p.id} className="flex gap-3 rounded-xl border border-slate-100 p-3.5">
              {sid && p.type === "homework" ? (
                  <button onClick={() => dispatch({ type: "DONE", sid, pid: p.id })} aria-label={t("save")} className={"w-10 h-10 shrink-0 rounded-xl grid place-items-center ring-1 ring-inset " + (done ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white ring-slate-300 text-transparent")}>
                    <Icon n="check" s={18} />
                  </button>
                ) : (
                  <span className={"w-10 h-10 shrink-0 rounded-xl grid place-items-center " + col[p.type]}>
                    <Icon n={ic[p.type]} s={18} />
                  </span>
                )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <Badge k={p.type === "notice" ? "yellow" : "blue"}>{t(p.type)}</Badge>
                  <Badge>{p.cls === "all" ? t("whole") : t("cls" + p.cls)}</Badge>
                  {p.sub && (<span className="text-xs text-slate-500 font-medium">{t("sub_" + p.sub)}</span>)}
                </div>
                <div className={"font-semibold text-slate-800 " + (done ? "line-through text-slate-400" : "")}>
                  {tx(p.title)}
                </div>
                {tx(p.body) && (<p className="text-sm text-slate-600 mt-0.5">{tx(p.body)}</p>)}
                <div className="text-xs text-slate-500 mt-1.5">
                  {f.d(p.date)}
                  {p.due ? (
                      <span> · <span className={p.due < TODAY ? "text-rose-600 font-semibold" : "font-semibold text-navy-700"}>{t("due_date")}: {f.d(p.due)}</span></span>
                    ) : ""}
                </div>
              </div>
              {canDel && (
                  <button onClick={() => dispatch({ type: "DEL_POST", id: p.id })} aria-label={t("del")} className="w-10 h-10 shrink-0 grid place-items-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                    <Icon n="trash" s={17} />
                  </button>
                )}
            </li>
          );
        })}
    </ul>
  );
}
