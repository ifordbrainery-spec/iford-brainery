// Lightweight SVG/CSS charts (no chart library): line chart and paired bars.
import { useState, useEffect, useRef } from 'react';
import { Meter } from './ui.jsx';

export function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(300);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setW(Math.max(240, Math.round(e[0].contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function LineChart({ labels, series, h = 200, max = 100, min = 0 }) {
  const [ref, W] = useWidth();
  const pl = 34, pr = 12, pt = 12, pb = 26, n = labels.length;
  const x = (i) => pl + (n < 2 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1));
  const y = (v) => pt + (1 - (v - min) / (max - min)) * (h - pt - pb);
  const every = Math.ceil(n / Math.max(2, Math.floor(W / 64)));
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} role="img" className="block">
        {[min, (min + max) / 2, max].map((tk) => (
            <g key={tk}>
              <line x1={pl} x2={W - pr} y1={y(tk)} y2={y(tk)} stroke="#e7e9f2" />
              <text x={pl - 8} y={y(tk) + 4} textAnchor="end" fontSize="12" fill="#8a90a6">{Math.round(tk)}</text>
            </g>
          ))}
        {labels.map((l, i) => (i % every === 0 && n - 1 - i >= every * 0.7) || i === n - 1 ? (
            <text key={"l" + i} x={x(i)} y={h - 6} textAnchor={n > 1 && i === n - 1 ? "end" : n > 1 && i === 0 ? "start" : "middle"} fontSize="12" fill="#8a90a6">
              {l}
            </text>
          ) : null)}
        {series.map((s) => (
            <g key={s.name}>
              <polyline fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? "5 5" : ""} points={s.values.map((v, i) => v == null ? null : `${x(i)},${y(v)}`).filter(Boolean).join(" ")} />
              {s.values.map((v, i) => v == null ? null : (
                  <circle key={i} cx={x(i)} cy={y(v)} r="4" fill="#fff" stroke={s.color} strokeWidth="2">
                    <title>{s.name}: {Math.round(v)}%</title>
                  </circle>
                ))}
            </g>
          ))}
      </svg>
      {series.length > 1 && (
          <div className="flex flex-wrap gap-4 mt-2 text-xs font-medium text-slate-600">
            {series.map((s) => (
                <span key={s.name} className="inline-flex items-center gap-1.5">
                  <i className="inline-block w-4 h-1 rounded" style={{ background: s.color }} />
                  {s.name}
                </span>
              ))}
          </div>
        )}
    </div>
  );
}

export function PairBars({ rows, aName, bName }) {
  return (
    <div className="space-y-3">
      {rows.map((r) => (
          <div key={r.label}>
            <div className="flex justify-between text-sm mb-1">
              <span className="font-medium text-slate-700">{r.label}</span>
              <span className="tabular-nums font-semibold text-navy-900">
                {r.a == null ? "—" : Math.round(r.a) + "%"}
                <span className="text-slate-400 font-normal"> / {r.b == null ? "—" : Math.round(r.b) + "%"}</span>
              </span>
            </div>
            <div className="space-y-1">
              <Meter pct={r.a} color={r.a >= r.b ? "#36429c" : "#c2410c"} />
              <Meter pct={r.b} color="#b8bdd3" h={5} />
            </div>
          </div>
        ))}
      <div className="flex gap-4 text-xs text-slate-500 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block w-3 h-2 rounded bg-navy-600" />
          {aName}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block w-3 h-2 rounded bg-[#b8bdd3]" />
          {bName}
        </span>
      </div>
    </div>
  );
}
