// SPARENZA programs: list with search & filters, add/edit, bulk add, delete, team registrations.
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Btn, Card, Empty, Field, Modal, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { isDone, parseBulk, teamCount } from '../../lib/fest.js';
import { uid } from '../../lib/utils.js';
import { DelBtn, IconBtn, KIND, NameFields, STAGE, TeamDot, bi, biOut, useFest } from './common.jsx';

const clampMax = (v) => Math.max(1, Math.min(50, Math.round(+v || 1)));

function ProgramForm({ p, onClose }) {
  const { dispatch, t, tx, toast } = useApp();
  const { ed, v } = useFest();
  const blank = { name: { en: '', ml: '' }, cat: v.cats[0]?.id || '', stage: 'stage', kind: 'ind', max: '1' };
  const [f, setF] = useState(p ? { name: bi(p.name), cat: p.cat, stage: p.stage, kind: p.kind, max: String(p.max) } : blank);
  const [err, setErr] = useState({});
  const set = (k, val) => setF((o) => ({ ...o, [k]: val }));
  const save = async (again) => {
    const er = {};
    if (!f.name.en.trim() && !f.name.ml.trim()) er.name = t('required');
    if (!f.cat) er.cat = t('required');
    const nm = biOut(f.name);
    if (!er.name && v.programs.some((x) => x.id !== p?.id && x.cat === f.cat && x.name.en.toLowerCase() === nm.en.toLowerCase())) er.name = t('dup_program');
    setErr(er);
    if (Object.keys(er).length) return;
    const rec = { ...(p || {}), id: p?.id || 'fp_' + uid(), ed: ed.id, name: nm, cat: f.cat, stage: f.stage, kind: f.kind, max: clampMax(f.max), sort: p?.sort ?? (Math.max(0, ...v.programs.map((x) => x.sort || 0)) + 1) };
    if (!(await dispatch({ type: 'FEST_PROG_SAVE', list: [rec] }))) return;
    toast(t('saved'));
    if (again) { setF({ ...blank, cat: f.cat, stage: f.stage, kind: f.kind, max: f.max }); setErr({}); } else onClose();
  };
  return (
    <Modal open onClose={onClose} title={p ? t('edit_program') : t('add_program')}>
      <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-3.5" noValidate>
        <NameFields val={f.name} set={(x) => set('name', x)} errEn={err.name} enLabel={t('program_name_en')} mlLabel={t('program_name_ml')} />
        <Field label={t('category')} err={err.cat}>
          <select className="fld" value={f.cat} onChange={(e) => set('cat', e.target.value)}>
            {!v.cats.length && <option value="">—</option>}
            {v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><div className="text-sm font-semibold text-slate-700 mb-1.5">{t('stage_type')}</div><Seg val={f.stage} on={(x) => set('stage', x)} opts={[['stage', t('stage')], ['off', t('off_stage')]]} /></div>
          <div><div className="text-sm font-semibold text-slate-700 mb-1.5">{t('participation')}</div><Seg val={f.kind} on={(x) => set('kind', x)} opts={[['ind', t('individual')], ['grp', t('group_item')]]} /></div>
        </div>
        <Field label={f.kind === 'grp' ? t('max_members_team') : t('max_per_team')}>
          <input type="number" min="1" max="50" inputMode="numeric" className="fld !w-32" value={f.max} onChange={(e) => set('max', e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 flex-wrap">
          <Btn kind="ghost" on={onClose}>{t('cancel')}</Btn>
          {!p && <Btn kind="ghost" on={() => save(true)}>{t('save_add_another')}</Btn>}
          <Btn type="submit">{t('save')}</Btn>
        </div>
      </form>
    </Modal>
  );
}

function BulkAdd({ onClose }) {
  const { dispatch, t, tx, toast } = useApp();
  const { ed, v } = useFest();
  const [cat, setCat] = useState(v.cats[0]?.id || '');
  const [stage, setStage] = useState('stage');
  const [kind, setKind] = useState('ind');
  const [max, setMax] = useState('1');
  const [text, setText] = useState('');
  const rows = parseBulk(text);
  const exists = new Set(v.programs.filter((p) => p.cat === cat).map((p) => p.name.en.toLowerCase()));
  const seen = new Set();
  const fresh = rows.filter((r) => { const k = r.en.toLowerCase(); if (exists.has(k) || seen.has(k)) return false; seen.add(k); return true; });
  const skipped = rows.length - fresh.length;
  const add = async () => {
    if (!fresh.length || !cat) return;
    let sort = Math.max(0, ...v.programs.map((x) => x.sort || 0));
    const list = fresh.map((r) => ({ id: 'fp_' + uid(), ed: ed.id, name: { en: r.en, ml: r.ml }, cat, stage, kind, max: clampMax(max), sort: ++sort }));
    if (await dispatch({ type: 'FEST_PROG_SAVE', list })) { toast(t('bulk_added').replace('{n}', list.length)); onClose(); }
  };
  return (
    <Modal open wide onClose={onClose} title={t('bulk_add')}>
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('category')}><select className="fld" value={cat} onChange={(e) => setCat(e.target.value)}>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select></Field>
          <Field label={kind === 'grp' ? t('max_members_team') : t('max_per_team')}><input type="number" min="1" max="50" className="fld" value={max} onChange={(e) => setMax(e.target.value)} /></Field>
          <div><div className="text-sm font-semibold text-slate-700 mb-1.5">{t('stage_type')}</div><Seg val={stage} on={setStage} opts={[['stage', t('stage')], ['off', t('off_stage')]]} /></div>
          <div><div className="text-sm font-semibold text-slate-700 mb-1.5">{t('participation')}</div><Seg val={kind} on={setKind} opts={[['ind', t('individual')], ['grp', t('group_item')]]} /></div>
        </div>
        <Field label={t('bulk_paste')}>
          <textarea className="fld !min-h-[200px] font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Qira’ath | ഖിറാഅത്ത്\nMadh Song | മദ്ഹ് ഗാനം\nPencil Drawing'} />
        </Field>
        <p className="text-xs text-slate-500 -mt-2">{t('bulk_help')}</p>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-sm text-slate-600">{t('bulk_preview').replace('{n}', fresh.length)}{skipped ? ' · ' + t('bulk_skipped').replace('{n}', skipped) : ''}</span>
          <div className="flex gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn on={add} disabled={!fresh.length || !cat}><Icon n="listPlus" s={16} />{t('add_n_programs').replace('{n}', fresh.length)}</Btn></div>
        </div>
        {fresh.length > 0 && (
          <ol className="max-h-48 overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm grid sm:grid-cols-2 gap-x-6 gap-y-1 list-decimal list-inside">
            {fresh.map((r, i) => <li key={i} className="truncate">{r.en}{r.ml !== r.en ? <span className="text-slate-500"> · {r.ml}</span> : null}</li>)}
          </ol>
        )}
      </div>
    </Modal>
  );
}

// register team members for one program (max per team is enforced)
export function Registrations({ p, onClose }) {
  const { dispatch, t, tx, toast, canEdit } = useApp();
  const { v } = useFest();
  const [sel, setSel] = useState(() => new Set(v.entriesOf[p.id] || []));
  const [q, setQ] = useState('');
  // a category nobody belongs to (e.g. "General") is open to every participant of the team
  const general = !v.parts.some((x) => x.cat === p.cat);
  const pool = (tid) => v.parts.filter((x) => x.team === tid && (general || x.cat === p.cat))
    .filter((x) => !q || tx(x.name).toLowerCase().includes(q.toLowerCase()) || String(x.chest).includes(q));
  const countIn = (tid) => [...sel].filter((id) => v.part[id]?.team === tid).length;
  const toggle = (x) => {
    if (!sel.has(x.id) && countIn(x.team) >= p.max) { toast(t('max_reached').replace('{n}', p.max)); return; }
    setSel((o) => { const n = new Set(o); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n; });
  };
  const save = async () => { if (await dispatch({ type: 'FEST_ENTRY_SET', prog: p.id, parts: [...sel] })) { toast(t('saved')); onClose(); } };
  return (
    <Modal open wide onClose={onClose} title={`${t('registrations')} — ${tx(p.name)}`}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 items-center text-sm text-slate-600">
          <Badge k="blue">{tx(v.cat[p.cat]?.name)}</Badge><Badge k="gray">{t(KIND[p.kind])}</Badge>
          <span>{t('max_per_team_short').replace('{n}', p.max)}</span>
          {general && <span className="text-xs">· {t('all_categories_open')}</span>}
        </div>
        <input className="fld" placeholder={t('search_name_chest')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {v.teams.map((tm) => {
            const l = pool(tm.id);
            const c = countIn(tm.id);
            return (
              <div key={tm.id} className="rounded-xl ring-1 ring-slate-200 overflow-hidden">
                <div className="px-3 py-2 flex items-center gap-2 text-sm font-bold" style={{ background: tm.color + '14', color: tm.color }}>
                  <TeamDot team={tm} />{tx(tm.name)}<span className={'ml-auto tabular-nums ' + (c >= p.max ? 'text-rose-600' : '')}>{c}/{p.max}</span>
                </div>
                <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {l.map((x) => (
                    <li key={x.id}>
                      <label className={'flex items-center gap-2.5 px-3 py-2 text-sm ' + (canEdit ? 'cursor-pointer hover:bg-slate-50' : '')}>
                        <input type="checkbox" className="w-4 h-4 accent-navy-700" checked={sel.has(x.id)} disabled={!canEdit} onChange={() => toggle(x)} />
                        <span className="w-10 text-slate-500 tabular-nums">{x.chest}</span><span className="truncate">{tx(x.name)}</span>
                      </label>
                    </li>
                  ))}
                  {!l.length && <li className="px-3 py-3 text-xs text-slate-500">{t('no_participants_team')}</li>}
                </ul>
              </div>
            );
          })}
        </div>
        {canEdit && <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn on={save}>{t('save')} ({sel.size})</Btn></div>}
      </div>
    </Modal>
  );
}

export function Programs({ openResult }) {
  const { dispatch, t, tx, toast, canEdit } = useApp();
  const { ed, v } = useFest();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [stage, setStage] = useState('all');
  const [st, setSt] = useState('all');
  const [edit, setEdit] = useState(undefined);
  const [bulk, setBulk] = useState(false);
  const [reg, setReg] = useState(null);
  const list = useMemo(() => v.programs.filter((p) => (cat === 'all' || p.cat === cat) && (stage === 'all' || p.stage === stage)
    && (st === 'all' || (st === 'done') === isDone(v, p.id))
    && (!q || `${p.name.en} ${p.name.ml}`.toLowerCase().includes(q.toLowerCase()))), [v, q, cat, stage, st]);
  if (!ed) return null;
  const done = v.programs.filter((p) => isDone(v, p.id)).length;
  const del = async (p) => { if (await dispatch({ type: 'FEST_PROG_DEL', id: p.id })) toast(t('removed')); };
  return (
    <div className="space-y-4">
      <Card c="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="text-sm text-slate-600"><b className="text-navy-900">{v.programs.length}</b> {t('programs_word')} · <span className="text-emerald-700 font-semibold">{done} {t('completed')}</span> · <span className="text-amber-700 font-semibold">{v.programs.length - done} {t('pending')}</span></div>
          {canEdit && (
            <div className="flex gap-2 flex-wrap">
              <Btn kind="ghost" on={() => setBulk(true)} disabled={!v.cats.length}><Icon n="listPlus" s={16} />{t('bulk_add')}</Btn>
              <Btn on={() => setEdit(null)} disabled={!v.cats.length}><Icon n="plus" s={16} />{t('add_program')}</Btn>
            </div>
          )}
        </div>
        {!v.cats.length && <p className="text-sm text-amber-700">{t('need_category_first')}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" s={16} /></span><input className="fld pl-10" placeholder={t('search_program')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search_program')} /></div>
          <select className="fld" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t('category')}><option value="all">{t('all_categories')}</option>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select>
          <select className="fld" value={stage} onChange={(e) => setStage(e.target.value)} aria-label={t('stage_type')}><option value="all">{t('stage')} + {t('off_stage')}</option><option value="stage">{t('stage')}</option><option value="off">{t('off_stage')}</option></select>
          <select className="fld" value={st} onChange={(e) => setSt(e.target.value)} aria-label={t('status')}><option value="all">{t('all_status')}</option><option value="pending">{t('pending')}</option><option value="done">{t('completed')}</option></select>
        </div>
      </Card>
      <Card c="overflow-hidden">
        {!list.length ? <div className="p-6"><Empty /></div> : (
          <ul className="divide-y divide-slate-100">
            {list.map((p) => {
              const regd = (v.entriesOf[p.id] || []).length;
              const fin = isDone(v, p.id);
              return (
                <li key={p.id} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1 basis-60">
                    <div className="font-semibold text-navy-900">{tx(p.name)}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5 items-center text-xs">
                      <Badge k="blue">{tx(v.cat[p.cat]?.name) || '—'}</Badge>
                      <Badge k={p.stage === 'stage' ? 'violet' : 'gray'}>{t(STAGE[p.stage])}</Badge>
                      <Badge k="gray">{t(KIND[p.kind])} · {p.max}/{t('team_word')}</Badge>
                      <Badge k={fin ? 'green' : 'yellow'}>{fin ? t('completed') : t('pending')}</Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="hidden sm:flex gap-1 mr-1">{v.teams.map((tm) => <span key={tm.id} title={tx(tm.name)} className="text-[11px] font-bold tabular-nums rounded-md px-1.5 py-0.5" style={{ color: tm.color, background: tm.color + '14' }}>{teamCount(v, p.id, tm.id)}</span>)}</span>
                    <Btn kind="ghost" c="!min-h-[38px] !px-3" on={() => setReg(p)}><Icon n="users" s={15} />{regd}</Btn>
                    {canEdit && openResult && <Btn kind="ghost" c="!min-h-[38px] !px-3" on={() => openResult(p)}><Icon n="award" s={15} />{fin ? t('edit_result') : t('enter_result')}</Btn>}
                    {canEdit && <IconBtn n="edit" label={t('edit')} on={() => setEdit(p)} />}
                    {canEdit && <DelBtn onDelete={() => del(p)} label={t('delete_program')} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {edit !== undefined && <ProgramForm p={edit} onClose={() => setEdit(undefined)} />}
      {bulk && <BulkAdd onClose={() => setBulk(false)} />}
      {reg && <Registrations p={reg} onClose={() => setReg(null)} />}
    </div>
  );
}
