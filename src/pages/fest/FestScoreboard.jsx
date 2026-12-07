// SPARENZA live scoreboard: team leaderboard, category breakdown, individual champions,
// searchable results, and printable result sheets. Used by staff, committee, parents, students
// and (when the live switch is on) the public page.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Card, Empty, H, Logo } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { isDone, resultPoints, whoName } from '../../lib/fest.js';
import { KIND, STAGE, TeamDot, TeamTag, Tabs, useFest } from './common.jsx';

const MEDAL = { 1: 'bg-amber-400 text-amber-950', 2: 'bg-slate-300 text-slate-800', 3: 'bg-orange-300 text-orange-950' };
const Medal = ({ pos }) => (pos ? <span className={'w-7 h-7 rounded-full grid place-items-center text-xs font-extrabold shrink-0 ' + MEDAL[pos]}>{pos}</span> : <span className="w-7 h-7 shrink-0" />);

function Leaderboard() {
  const { t, tx } = useApp();
  const { v, sb } = useFest();
  if (!v.teams.length) return <Card c="p-6"><Empty /></Card>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {sb.teams.map((r) => (
          <Card key={r.team.id} c="p-4 relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: r.team.color }} />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-500">#{r.rank}</div>
                <div className="font-extrabold text-navy-900 text-lg leading-tight truncate">{tx(r.team.name)}</div>
                {r.team.captain && <div className="text-xs text-slate-500 truncate">{t('captain')}: {r.team.captain}</div>}
              </div>
              {r.rank === 1 && r.pts > 0 && <span className="text-amber-500"><Icon n="crown" s={26} /></span>}
            </div>
            <div className="mt-2 text-4xl font-extrabold tabular-nums" style={{ color: r.team.color }}>{r.pts}<span className="text-sm font-semibold text-slate-400 ml-1">{t('pts')}</span></div>
            <div className="mt-2 flex gap-3 text-xs text-slate-600 tabular-nums"><span>🥇 {r.firsts}</span><span>🥈 {r.seconds}</span><span>🥉 {r.thirds}</span></div>
          </Card>
        ))}
      </div>
      <Card c="p-5">
        <H>{t('team_points_chart')}</H>
        <ul className="space-y-3" aria-label={t('team_points_chart')}>
          {sb.teams.map((r) => (
            <li key={r.team.id} className="grid grid-cols-[minmax(0,9rem)_1fr_3.5rem] items-center gap-3 text-sm">
              <span className="font-semibold truncate flex items-center gap-2"><TeamDot team={r.team} />{tx(r.team.name)}</span>
              <span className="h-7 rounded-lg bg-slate-100 overflow-hidden"><span className="block h-full rounded-lg transition-all duration-700" style={{ width: `${(r.pts / sb.max) * 100}%`, background: r.team.color }} /></span>
              <b className="tabular-nums text-right">{r.pts}</b>
            </li>
          ))}
        </ul>
      </Card>
      <Card c="p-5">
        <H>{t('category_breakdown')}</H>
        <div className="scroll">
          <table className="w-full text-sm min-w-[480px]">
            <thead><tr className="text-left text-slate-500 border-b border-slate-100">
              <th className="py-2 pr-3 font-semibold">{t('team_word')}</th>
              {v.cats.map((c) => <th key={c.id} className="py-2 px-2 font-semibold text-right">{tx(c.name)}</th>)}
              <th className="py-2 pl-2 font-semibold text-right">{t('total')}</th>
            </tr></thead>
            <tbody>
              {sb.teams.map((r) => (
                <tr key={r.team.id} className="border-b border-slate-50">
                  <td className="py-2.5 pr-3"><TeamTag team={r.team} /></td>
                  {v.cats.map((c) => <td key={c.id} className="py-2.5 px-2 text-right tabular-nums">{r.byCat[c.id] || 0}</td>)}
                  <td className="py-2.5 pl-2 text-right font-extrabold tabular-nums">{r.pts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Champions({ top = 5 }) {
  const { t, tx } = useApp();
  const { v, sb } = useFest();
  if (!v.cats.length) return <Card c="p-6"><Empty /></Card>;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {v.cats.map((c) => {
        const l = (sb.champions[c.id] || []).slice(0, top);
        return (
          <Card key={c.id} c="p-5">
            <H>{tx(c.name)} · {t('kalaprathibha')}</H>
            {!l.length ? <p className="text-sm text-slate-500">{t('no_champion_yet')}</p> : (
              <ol className="space-y-2">
                {l.map((x) => (
                  <li key={x.part.id} className={'flex items-center gap-3 rounded-xl px-3 py-2 ' + (x.rank === 1 ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-slate-50')}>
                    <Medal pos={x.rank <= 3 ? x.rank : null} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-navy-900 truncate">{tx(x.part.name)}</span>
                      <span className="block text-xs text-slate-500">#{x.part.chest} · {tx(v.team[x.part.team]?.name)} · {x.items} {t('items_word')}</span>
                    </span>
                    <b className="tabular-nums text-navy-800">{x.pts}</b>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// programs with results, filtered by program name, team, category and chest number
export function useResultFilter(v) {
  const [f, setF] = useState({ q: '', team: 'all', cat: 'all', chest: '' });
  const list = useMemo(() => {
    const chest = f.chest.trim();
    const cp = chest ? v.parts.find((x) => String(x.chest) === chest) : null;
    return v.programs.filter((p) => isDone(v, p.id)).filter((p) => {
      if (f.cat !== 'all' && p.cat !== f.cat) return false;
      if (f.q && !`${p.name.en} ${p.name.ml}`.toLowerCase().includes(f.q.toLowerCase())) return false;
      const rs = v.resultsOf[p.id] || [];
      if (f.team !== 'all' && !rs.some((r) => (p.kind === 'grp' ? r.team : v.part[r.part]?.team) === f.team)) return false;
      if (chest) {
        if (!cp) return false;
        const hit = p.kind === 'grp' ? rs.some((r) => r.team === cp.team) && (v.entriesOf[p.id] || []).includes(cp.id) : rs.some((r) => r.part === cp.id);
        if (!hit) return false;
      }
      return true;
    });
  }, [v, f]);
  return [f, setF, list];
}

export function ResultCard({ p, compact }) {
  const { t, tx } = useApp();
  const { v, sb } = useFest();
  const rs = v.resultsOf[p.id] || [];
  return (
    <div className={compact ? 'pc-avoid break-inside-avoid py-2 border-b border-slate-200' : 'rounded-2xl ring-1 ring-slate-200 bg-white p-4'}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="font-bold text-navy-900">{tx(p.name)}</div>
          <div className="text-xs text-slate-500">{tx(v.cat[p.cat]?.name)} · {t(STAGE[p.stage])} · {t(KIND[p.kind])}</div>
        </div>
      </div>
      <ul className="space-y-1.5">
        {rs.map((r) => {
          const team = v.team[p.kind === 'grp' ? r.team : v.part[r.part]?.team];
          return (
            <li key={r.id} className="flex items-center gap-2.5 text-sm">
              <Medal pos={r.pos} />
              {p.kind !== 'grp' && <span className="w-10 text-xs text-slate-500 tabular-nums">#{v.part[r.part]?.chest}</span>}
              <span className="min-w-0 flex-1 truncate font-medium">{whoName(v, r, tx)}{p.kind !== 'grp' && team ? <span className="text-slate-500 font-normal"> · {tx(team.name)}</span> : null}</span>
              {r.grade && <Badge k={r.grade === 'A' ? 'green' : r.grade === 'B' ? 'blue' : 'gray'}>{r.grade}</Badge>}
              <b className="tabular-nums w-8 text-right" style={{ color: team?.color }}>+{resultPoints(r, p, sb.rules)}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ResultsList({ onPrint }) {
  const { t, tx } = useApp();
  const { v } = useFest();
  const [f, setF, list] = useResultFilter(v);
  const set = (k, val) => setF((o) => ({ ...o, [k]: val }));
  return (
    <div className="space-y-4">
      <Card c="p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] items-center">
        <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" s={16} /></span><input className="fld pl-10" placeholder={t('search_program')} value={f.q} onChange={(e) => set('q', e.target.value)} aria-label={t('search_program')} /></div>
        <select className="fld" value={f.team} onChange={(e) => set('team', e.target.value)} aria-label={t('team_word')}><option value="all">{t('all_teams')}</option>{v.teams.map((tm) => <option key={tm.id} value={tm.id}>{tx(tm.name)}</option>)}</select>
        <select className="fld" value={f.cat} onChange={(e) => set('cat', e.target.value)} aria-label={t('category')}><option value="all">{t('all_categories')}</option>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select>
        <input className="fld" inputMode="numeric" placeholder={t('chest_no')} value={f.chest} onChange={(e) => set('chest', e.target.value)} aria-label={t('chest_no')} />
        <button onClick={() => onPrint('results', list)} className="inline-flex items-center justify-center gap-2 rounded-xl ring-1 ring-slate-200 bg-white px-4 min-h-[44px] text-sm font-semibold text-navy-700 hover:bg-slate-50"><Icon n="printer" s={15} />{t('print_results')}</button>
      </Card>
      <div className="text-sm text-slate-500">{t('results_count').replace('{n}', list.length)}</div>
      {!list.length ? <Card c="p-6"><Empty /></Card> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">{list.map((p) => <ResultCard key={p.id} p={p} />)}</div>}
    </div>
  );
}

// printable sheet (portal, uses the same print CSS as progress cards)
function FestPrint({ mode, list, onClose }) {
  const { t, tx } = useApp();
  const f = useFmt();
  const { ed, v, sb } = useFest();
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const print = () => { try { window.print(); } catch (e) { /* not available */ } };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('print_word')} className="print-overlay fixed inset-0 z-[80] bg-slate-200/95 overflow-y-auto p-3 sm:p-6">
      <div className="no-print sticky top-0 z-10 max-w-[820px] mx-auto mb-4 flex items-center justify-between gap-2 rounded-2xl bg-white shadow p-2.5">
        <span className="font-bold text-navy-900 px-2">{mode === 'results' ? t('result_sheet') : t('scoreboard_sheet')}</span>
        <span className="flex gap-2">
          <button onClick={print} className="inline-flex items-center gap-2 rounded-xl bg-navy-700 text-white font-semibold px-4 min-h-[44px]"><Icon n="printer" s={16} />{t('print_pdf')}</button>
          <button onClick={onClose} aria-label={t('close')} className="w-11 h-11 grid place-items-center rounded-xl ring-1 ring-slate-200"><Icon n="x" /></button>
        </span>
      </div>
      <div className="pc-card max-w-[820px] mx-auto bg-white rounded-2xl shadow p-6 sm:p-8 text-[13px] text-slate-800">
        <div className="flex items-center gap-3 border-b-2 border-navy-800 pb-3 mb-4">
          <Logo s={44} />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-extrabold text-navy-900">{t('app')}</div>
            <div className="text-slate-600">{tx(ed?.name)} · {mode === 'results' ? t('result_sheet') : t('scoreboard_sheet')}</div>
          </div>
          <div className="text-right text-xs text-slate-500">{f.d(new Date().toISOString().slice(0, 10))}<br />{sb.done}/{sb.total} {t('completed')}</div>
        </div>
        {mode === 'scoreboard' && (
          <>
            <table className="w-full mb-5 border-collapse">
              <thead><tr className="bg-slate-100 text-left"><th className="p-2">#</th><th className="p-2">{t('team_word')}</th>{v.cats.map((c) => <th key={c.id} className="p-2 text-right">{tx(c.name)}</th>)}<th className="p-2 text-center">1/2/3</th><th className="p-2 text-right">{t('total')}</th></tr></thead>
              <tbody>{sb.teams.map((r) => (
                <tr key={r.team.id} className="border-b border-slate-200">
                  <td className="p-2 font-bold">{r.rank}</td>
                  <td className="p-2 font-semibold"><span className="inline-flex items-center gap-2"><TeamDot team={r.team} />{tx(r.team.name)}</span></td>
                  {v.cats.map((c) => <td key={c.id} className="p-2 text-right tabular-nums">{r.byCat[c.id] || 0}</td>)}
                  <td className="p-2 text-center tabular-nums">{r.firsts}/{r.seconds}/{r.thirds}</td>
                  <td className="p-2 text-right font-extrabold tabular-nums">{r.pts}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="font-bold text-navy-900 mb-2">{t('kalaprathibha')}</div>
            <div className="grid grid-cols-2 gap-4 mb-2">
              {v.cats.map((c) => (
                <div key={c.id} className="pc-avoid">
                  <div className="font-semibold mb-1">{tx(c.name)}</div>
                  {(sb.champions[c.id] || []).slice(0, 3).map((x) => <div key={x.part.id} className="flex justify-between border-b border-slate-100 py-0.5"><span>{x.rank}. {tx(x.part.name)} <span className="text-slate-500">(#{x.part.chest}, {tx(v.team[x.part.team]?.name)})</span></span><b>{x.pts}</b></div>)}
                  {!(sb.champions[c.id] || []).length && <div className="text-slate-400">—</div>}
                </div>
              ))}
            </div>
          </>
        )}
        {mode === 'results' && (
          <div className="columns-1 sm:columns-2 gap-6">
            {list.map((p) => <ResultCard key={p.id} p={p} compact />)}
            {!list.length && <p className="text-slate-500">—</p>}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function FestScoreboard() {
  const { t, tx } = useApp();
  const { ed, sb, fest } = useFest();
  const [tab, setTab] = useState('board');
  const [print, setPrint] = useState(null);
  const updated = useMemo(() => new Date(), [fest]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ed) return <Card c="p-6 text-center"><Empty /><p className="text-sm text-slate-500">{t('no_edition')}</p></Card>;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-5 text-white bg-gradient-to-r from-navy-900 via-navy-700 to-violet-700 flex flex-wrap items-center gap-4 justify-between">
        <div className="min-w-0">
          <div className="text-xs font-bold tracking-[0.2em] text-navy-100 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />{t('live_word').toUpperCase()} · {t('updated_at').replace('{x}', updated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</div>
          <div className="text-2xl sm:text-3xl font-extrabold">{tx(ed.name)}</div>
          <div className="text-navy-100 text-sm">{t('programs_done').replace('{a}', sb.done).replace('{b}', sb.total)}</div>
        </div>
        <button onClick={() => setPrint({ mode: 'scoreboard', list: [] })} className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-4 min-h-[44px] text-sm font-semibold"><Icon n="printer" s={16} />{t('print_scoreboard')}</button>
      </div>
      <Tabs val={tab} on={setTab} tabs={[['board', t('team_leaderboard'), 'trophy'], ['champ', t('kalaprathibha'), 'award'], ['res', t('results_t'), 'flag']]} />
      {tab === 'board' && <Leaderboard />}
      {tab === 'champ' && <Champions />}
      {tab === 'res' && <ResultsList onPrint={(mode, list) => setPrint({ mode, list })} />}
      {print && <FestPrint mode={print.mode} list={print.list} onClose={() => setPrint(null)} />}
    </div>
  );
}
