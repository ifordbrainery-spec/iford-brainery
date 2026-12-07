// SPARENZA results: enter / edit / delete the winners and grades of each program.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Btn, Card, Empty, Modal, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { GRADES, POSITIONS, isDone, resultPoints, whoName } from '../../lib/fest.js';
import { uid } from '../../lib/utils.js';
import { DelBtn, KIND, STAGE, TeamDot, useFest } from './common.jsx';

export function ResultForm({ p, onClose }) {
  const { dispatch, t, tx, toast } = useApp();
  const { v, sb } = useFest();
  const grp = p.kind === 'grp';
  const existing = v.resultsOf[p.id] || [];
  const [rows, setRows] = useState(() => (existing.length
    ? existing.map((r) => ({ k: uid(), pos: r.pos ? String(r.pos) : '', who: grp ? r.team : r.part, grade: r.grade || '' }))
    : POSITIONS.map((n) => ({ k: uid(), pos: String(n), who: '', grade: '' }))));
  const [err, setErr] = useState('');
  const set = (k, f, val) => setRows((o) => o.map((r) => (r.k === k ? { ...r, [f]: val } : r)));
  const reg = new Set(v.entriesOf[p.id] || []);
  // registered participants first, then everyone else in the program's category (or all, for an open category)
  const open = !v.parts.some((x) => x.cat === p.cat);
  const others = v.parts.filter((x) => !reg.has(x.id) && (open || x.cat === p.cat));
  const regList = v.parts.filter((x) => reg.has(x.id));
  const label = (x) => `${x.chest} · ${tx(x.name)} (${tx(v.team[x.team]?.name) || '—'})`;
  const pts = (r) => (r.who && (r.pos || r.grade) ? resultPoints({ pos: +r.pos || null, grade: r.grade || null }, p, sb.rules) : 0);
  const save = async () => {
    const filled = rows.filter((r) => r.who);
    if (!filled.length) return setErr(t('result_need_one'));
    if (filled.some((r) => !r.pos && !r.grade)) return setErr(t('result_need_pos_grade'));
    const whos = filled.map((r) => r.who);
    if (new Set(whos).size !== whos.length) return setErr(grp ? t('result_dup_team') : t('result_dup_part'));
    const results = filled.map((r) => ({ id: 'fr_' + uid(), prog: p.id, pos: +r.pos || null, grade: r.grade || null, part: grp ? null : r.who, team: grp ? r.who : v.part[r.who]?.team }));
    if (await dispatch({ type: 'FEST_RESULT_SET', prog: p.id, results })) { toast(existing.length ? t('result_updated') : t('result_published')); onClose(); }
  };
  const remove = async () => { if (await dispatch({ type: 'FEST_RESULT_DEL', prog: p.id })) { toast(t('result_deleted')); onClose(); } };
  return (
    <Modal open wide onClose={onClose} title={`${t('result_word')} — ${tx(p.name)}`}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          <Badge k="blue">{tx(v.cat[p.cat]?.name)}</Badge><Badge k="gray">{t(STAGE[p.stage])}</Badge><Badge k="gray">{t(KIND[p.kind])}</Badge>
          {!grp && <span className="text-slate-500">{regList.length} {t('registered_word')}</span>}
        </div>
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.k} className="rounded-xl ring-1 ring-slate-200 p-2.5 grid grid-cols-[5.5rem_1fr] sm:grid-cols-[6rem_1fr_9rem_3.5rem_auto] gap-2 items-center">
              <select className="fld" value={r.pos} onChange={(e) => set(r.k, 'pos', e.target.value)} aria-label={t('position')}>
                <option value="">{t('no_place')}</option>{POSITIONS.map((n) => <option key={n} value={n}>{t('pos_' + n)}</option>)}
              </select>
              <select className="fld" value={r.who} onChange={(e) => set(r.k, 'who', e.target.value)} aria-label={grp ? t('team_word') : t('participant')}>
                <option value="">—</option>
                {grp ? v.teams.map((tm) => <option key={tm.id} value={tm.id}>{tx(tm.name)}</option>) : (
                  <>
                    {regList.length > 0 && <optgroup label={t('registered_word')}>{regList.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}</optgroup>}
                    {others.length > 0 && <optgroup label={t('others_word')}>{others.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}</optgroup>}
                  </>
                )}
              </select>
              <div className="col-span-2 flex items-center gap-2 sm:contents">
                <Seg val={r.grade} on={(g) => set(r.k, 'grade', g)} opts={[['', '—'], ...GRADES.map((g) => [g, g])]} />
                <span className="ml-auto sm:ml-0 text-sm font-bold text-navy-800 tabular-nums text-right">+{pts(r)}</span>
                <button onClick={() => setRows((o) => o.filter((x) => x.k !== r.k))} aria-label={t('remove')} className="w-9 h-9 grid place-items-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 justify-self-end"><Icon n="x" s={16} /></button>
              </div>
            </div>
          ))}
        </div>
        <button onClick={() => setRows((o) => [...o, { k: uid(), pos: '', who: '', grade: '' }])} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 min-h-[36px]"><Icon n="plus" s={15} />{t('add_result_row')}</button>
        <p className="text-xs text-slate-500">{t('result_help')}</p>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
          {existing.length ? <DelBtn onDelete={remove} label={t('delete_result')} /> : <span />}
          <div className="flex gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn on={save}><Icon n="check" s={16} />{existing.length ? t('save_changes') : t('publish_result')}</Btn></div>
        </div>
      </div>
    </Modal>
  );
}

export function Results() {
  const { t, tx } = useApp();
  const { ed, v } = useFest();
  const [st, setSt] = useState('pending');
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  if (!ed) return null;
  const list = v.programs.filter((p) => (st === 'all' || (st === 'done') === isDone(v, p.id)) && (cat === 'all' || p.cat === cat)
    && (!q || `${p.name.en} ${p.name.ml}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="space-y-4">
      <Card c="p-4 grid gap-2 sm:grid-cols-[auto_1fr_1fr] items-center">
        <Seg val={st} on={setSt} opts={[['pending', t('pending')], ['done', t('completed')], ['all', t('all')]]} />
        <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" s={16} /></span><input className="fld pl-10" placeholder={t('search_program')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search_program')} /></div>
        <select className="fld" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t('category')}><option value="all">{t('all_categories')}</option>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select>
      </Card>
      <Card c="overflow-hidden">
        {!list.length ? <div className="p-6"><Empty /></div> : (
          <ul className="divide-y divide-slate-100">
            {list.map((p) => {
              const rs = v.resultsOf[p.id] || [];
              return (
                <li key={p.id} className="px-4 py-3 flex items-center gap-3 flex-wrap">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="font-semibold text-navy-900">{tx(p.name)} <span className="text-xs font-normal text-slate-500">· {tx(v.cat[p.cat]?.name)} · {t(KIND[p.kind])}</span></div>
                    {rs.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                        {rs.filter((r) => r.pos).map((r) => <span key={r.id} className="inline-flex items-center gap-1"><b>{r.pos}.</b><TeamDot team={v.team[p.kind === 'grp' ? r.team : v.part[r.part]?.team]} s={8} />{whoName(v, r, tx)}{r.grade ? ` (${r.grade})` : ''}</span>)}
                      </div>
                    )}
                  </div>
                  <Btn kind={rs.length ? 'ghost' : 'primary'} c="!min-h-[38px]" on={() => setOpen(p)}><Icon n={rs.length ? 'edit' : 'award'} s={15} />{rs.length ? t('edit_result') : t('enter_result')}</Btn>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {open && <ResultForm p={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
