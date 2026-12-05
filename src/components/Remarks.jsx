import { Empty } from './ui.jsx';
import { useApp, useFmt } from '../context.js';

export function Remarks({ sid, limit }) {
  const { state, tx } = useApp();
  const f = useFmt();
  const l = state.remarks.filter((r) => r.sid === sid).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit || 99);
  return l.length ? (
    <ul className="space-y-3">
      {l.map((r) => (
          <li key={r.id} className="rounded-xl bg-slate-50 p-3.5">
            <p className="text-sm text-slate-800">{tx(r.text)}</p>
            <div className="text-xs text-slate-500 mt-1.5">{tx(r.by)} · {f.d(r.date)}</div>
          </li>
        ))}
    </ul>
  ) : (<Empty />);
}
