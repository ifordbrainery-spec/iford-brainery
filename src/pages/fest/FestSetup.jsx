// SPARENZA: editions & live switch, point rules, teams, categories.
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Btn, Card, Empty, Field, H, Modal } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { DEFAULT_RULES, GRADES, POSITIONS, TEAM_COLORS, rulesOf } from '../../lib/fest.js';
import { uid } from '../../lib/utils.js';
import { DelBtn, IconBtn, NameFields, Toggle, bi, biOut, useFest } from './common.jsx';

/* ---------- live scoreboard switch (also on the Settings page) ---------- */
export function LiveSwitch({ compact }) {
  const { state, dispatch, t, toast, canEdit } = useApp();
  const on = !!state.settings.fest_live;
  const set = async (v) => { if (await dispatch({ type: 'SETTING_SAVE', key: 'fest_live', value: v })) toast(v ? t('fest_live_on') : t('fest_live_off')); };
  return (
    <div className={'flex items-start gap-3 ' + (compact ? '' : 'rounded-2xl p-4 ' + (on ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-slate-50 ring-1 ring-slate-200'))}>
      <Toggle on={on} onChange={set} label={t('fest_live_label')} disabled={!canEdit} />
      <div className="min-w-0">
        <div className="font-semibold text-navy-900 flex items-center gap-2 flex-wrap">{t('fest_live_label')} {on ? <Badge k="green">{t('live_word')}</Badge> : <Badge k="gray">{t('hidden_word')}</Badge>}</div>
        <p className="text-xs text-slate-500 mt-0.5">{t('fest_live_help')}</p>
      </div>
    </div>
  );
}

/* ---------- editions ---------- */
function EditionForm({ e, onClose }) {
  const { dispatch, t, tx, toast } = useApp();
  const { ed: cur, v } = useFest();
  const [name, setName] = useState(bi(e?.name || { en: `SPARENZA ${new Date().getFullYear() + (e ? 0 : 1)}`, ml: '' }));
  const [year, setYear] = useState(String(e?.year || new Date().getFullYear() + 1));
  const [start, setStart] = useState(e?.start || '');
  const [end, setEnd] = useState(e?.end || '');
  const [copy, setCopy] = useState(!e && !!cur);
  const [err, setErr] = useState({});
  const save = async (ev) => {
    ev.preventDefault();
    const er = {};
    if (!name.en.trim() && !name.ml.trim()) er.name = t('required');
    if (!/^20\d{2}$/.test(year)) er.year = '2027';
    if (start && end && end < start) er.end = t('end_before_start');
    setErr(er);
    if (Object.keys(er).length) return;
    const rec = { ...(e || {}), id: e?.id || 'fe_' + uid(), name: biOut(name), year: +year, start: start || null, end: end || null, rules: e?.rules || (copy && cur?.rules) || JSON.parse(JSON.stringify(DEFAULT_RULES)) };
    if (!(await dispatch({ type: 'FEST_ED_SAVE', e: rec }))) return;
    if (!e && copy && cur) { // new edition: carry over teams & categories (no programs, participants or results)
      for (const tm of v.teams) await dispatch({ type: 'FEST_TEAM_SAVE', t: { ...tm, id: 'ft_' + uid(), ed: rec.id } });
      for (const c of v.cats) await dispatch({ type: 'FEST_CAT_SAVE', c: { ...c, id: 'fc_' + uid(), ed: rec.id } });
    }
    if (!e) await dispatch({ type: 'SETTING_SAVE', key: 'fest_edition', value: rec.id });
    toast(t('saved')); onClose();
  };
  return (
    <Modal open onClose={onClose} title={e ? t('edit_edition') : t('new_edition')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <NameFields val={name} set={setName} errEn={err.name} enLabel={t('edition_name_en')} mlLabel={t('edition_name_ml')} />
        <div className="grid grid-cols-3 gap-3">
          <Field label={t('year_word')} err={err.year}><input inputMode="numeric" maxLength={4} className="fld" value={year} onChange={(x) => setYear(x.target.value.replace(/\D/g, ''))} /></Field>
          <Field label={t('start_date')}><input type="date" className="fld" value={start || ''} onChange={(x) => setStart(x.target.value)} /></Field>
          <Field label={t('end_date')} err={err.end}><input type="date" className="fld" value={end || ''} onChange={(x) => setEnd(x.target.value)} /></Field>
        </div>
        {!e && cur && (
          <label className="flex items-start gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" className="w-4 h-4 mt-0.5 accent-navy-700" checked={copy} onChange={(x) => setCopy(x.target.checked)} />
            <span>{t('copy_teams_from').replace('{x}', tx(cur.name))}</span>
          </label>
        )}
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

export function Editions() {
  const { state, dispatch, t, tx, toast, canEdit } = useApp();
  const f = useFmt();
  const { fest, ed } = useFest();
  const [edit, setEdit] = useState(undefined);
  const list = [...fest.editions].sort((a, b) => (b.year || 0) - (a.year || 0));
  const counts = (id) => ({ p: fest.programs.filter((x) => x.ed === id).length, s: fest.parts.filter((x) => x.ed === id).length });
  const del = async (e) => {
    if (!(await dispatch({ type: 'FEST_ED_DEL', id: e.id }))) return;
    if (state.settings.fest_edition === e.id) await dispatch({ type: 'SETTING_SAVE', key: 'fest_edition', value: null });
    toast(t('removed'));
  };
  return (
    <Card c="p-5">
      <H right={canEdit && <Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('new_edition')}</Btn>}>{t('fest_editions')}</H>
      {!list.length ? <div className="text-center"><Empty /><p className="text-sm text-slate-500">{t('no_edition')}</p></div> : (
        <ul className="divide-y divide-slate-100">
          {list.map((e) => {
            const c = counts(e.id);
            const active = ed?.id === e.id;
            return (
              <li key={e.id} className="py-3 flex items-center gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-navy-900 flex items-center gap-2 flex-wrap">{tx(e.name)} {active && <Badge k="blue">{t('current_word')}</Badge>}</div>
                  <div className="text-xs text-slate-500">{e.year}{e.start ? ' · ' + f.d(e.start) : ''}{e.end ? ' – ' + f.d(e.end) : ''} · {c.p} {t('programs_word')} · {c.s} {t('participants_word')}</div>
                </div>
                {canEdit && !active && <Btn kind="ghost" c="!min-h-[38px]" on={async () => { if (await dispatch({ type: 'SETTING_SAVE', key: 'fest_edition', value: e.id })) toast(t('switched_to').replace('{x}', tx(e.name))); }}><Icon n="refresh" s={14} />{t('switch_word')}</Btn>}
                {canEdit && <IconBtn n="edit" label={t('edit')} on={() => setEdit(e)} />}
                {canEdit && <DelBtn onDelete={() => del(e)} label={t('delete_edition')} />}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-slate-500 mt-3">{t('edition_help')}</p>
      {edit !== undefined && <EditionForm e={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

/* ---------- point rules ---------- */
export function PointRules() {
  const { dispatch, t, toast, canEdit } = useApp();
  const { ed } = useFest();
  const [r, setR] = useState(() => rulesOf(ed));
  const [key, setKey] = useState(ed?.id);
  if (key !== ed?.id) { setKey(ed?.id); setR(rulesOf(ed)); }
  if (!ed) return null;
  const cell = (val, on, lb) => <input inputMode="numeric" aria-label={lb} disabled={!canEdit} className="w-16 h-10 text-center rounded-lg border border-slate-200 tabular-nums disabled:bg-slate-50" value={val} onChange={(e) => on(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} />;
  const setPos = (k, i, v) => setR((o) => ({ ...o, [k]: o[k].map((x, j) => (j === i ? v : x)) }));
  const setGr = (k, g, v) => setR((o) => ({ ...o, [k]: { ...o[k], [g]: v } }));
  const clean = (o) => ({ ind: o.ind.map((x) => +x || 0), grp: o.grp.map((x) => +x || 0), gradeInd: Object.fromEntries(GRADES.map((g) => [g, +o.gradeInd[g] || 0])), gradeGrp: Object.fromEntries(GRADES.map((g) => [g, +o.gradeGrp[g] || 0])) });
  const dirty = JSON.stringify(clean(r)) !== JSON.stringify(rulesOf(ed));
  const save = async () => { if (await dispatch({ type: 'FEST_ED_SAVE', e: { ...ed, rules: clean(r) } })) toast(t('points_recalc')); };
  const rows = [['ind', 'gradeInd', t('individual')], ['grp', 'gradeGrp', t('group_item')]];
  return (
    <Card c="p-5">
      <H>{t('point_rules')}</H>
      <p className="text-sm text-slate-500 -mt-2 mb-3">{t('point_rules_help')}</p>
      <div className="scroll">
        <table className="text-sm min-w-[520px]">
          <thead><tr className="text-slate-500 text-left">
            <th className="py-2 pr-3 font-semibold" />
            {POSITIONS.map((p) => <th key={p} className="py-2 px-1 font-semibold text-center">{t('pos_' + p)}</th>)}
            <th className="w-4" />
            {GRADES.map((g) => <th key={g} className="py-2 px-1 font-semibold text-center">{t('grade')} {g}</th>)}
          </tr></thead>
          <tbody>
            {rows.map(([pk, gk, lb]) => (
              <tr key={pk}>
                <td className="py-1.5 pr-3 font-semibold text-navy-900 whitespace-nowrap">{lb}</td>
                {POSITIONS.map((p, i) => <td key={p} className="px-1 py-1.5 text-center">{cell(r[pk][i], (v) => setPos(pk, i, v), `${lb} ${t('pos_' + p)}`)}</td>)}
                <td />
                {GRADES.map((g) => <td key={g} className="px-1 py-1.5 text-center">{cell(r[gk][g], (v) => setGr(gk, g, v), `${lb} ${t('grade')} ${g}`)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit && (
        <div className="flex justify-between items-center gap-2 mt-3 flex-wrap">
          <button onClick={() => setR(JSON.parse(JSON.stringify(DEFAULT_RULES)))} className="text-sm font-semibold text-slate-500 hover:text-navy-700 min-h-[36px]">{t('reset_defaults')}</button>
          <Btn on={save} disabled={!dirty}>{t('save')}</Btn>
        </div>
      )}
    </Card>
  );
}

/* ---------- teams ---------- */
function TeamForm({ tm, onClose }) {
  const { dispatch, t, toast } = useApp();
  const { ed, v } = useFest();
  const [name, setName] = useState(bi(tm?.name));
  const [color, setColor] = useState(tm?.color || TEAM_COLORS[v.teams.length % TEAM_COLORS.length]);
  const [captain, setCaptain] = useState(tm?.captain || '');
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!name.en.trim() && !name.ml.trim()) return setErr(t('required'));
    const nm = biOut(name);
    if (v.teams.some((x) => x.id !== tm?.id && x.name.en.toLowerCase() === nm.en.toLowerCase())) return setErr(t('dup_name'));
    const rec = { ...(tm || {}), id: tm?.id || 'ft_' + uid(), ed: ed.id, name: nm, color, captain: captain.trim() || null, sort: tm?.sort ?? v.teams.length };
    if (await dispatch({ type: 'FEST_TEAM_SAVE', t: rec })) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={tm ? t('edit_team') : t('add_team')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <NameFields val={name} set={setName} errEn={err} enLabel={t('team_name_en')} mlLabel={t('team_name_ml')} />
        <Field label={t('captain')}><input className="fld" value={captain} onChange={(e) => setCaptain(e.target.value)} placeholder={t('captain_ph')} /></Field>
        <div>
          <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('badge_color')}</div>
          <div className="flex flex-wrap gap-2 items-center">
            {TEAM_COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
                className={'w-9 h-9 rounded-full grid place-items-center ' + (color === c ? 'ring-2 ring-offset-2 ring-navy-700' : '')} style={{ background: c }}>
                {color === c && <Icon n="check" s={16} c="text-white" />}
              </button>
            ))}
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-9 h-9 rounded-full overflow-hidden cursor-pointer" aria-label={t('custom_color')} />
          </div>
        </div>
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

export function Teams() {
  const { dispatch, t, tx, toast, canEdit } = useApp();
  const { ed, v, sb } = useFest();
  const [edit, setEdit] = useState(undefined);
  if (!ed) return null;
  const pts = Object.fromEntries(sb.teams.map((r) => [r.team.id, r.pts]));
  const del = async (tm) => {
    const used = v.parts.some((p) => p.team === tm.id) || v.results.some((r) => r.team === tm.id);
    if (used) return toast(t('team_in_use'));
    if (await dispatch({ type: 'FEST_TEAM_DEL', id: tm.id })) toast(t('removed'));
  };
  return (
    <Card c="p-5">
      <H right={canEdit && <Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_team')}</Btn>}>{t('teams_t')}</H>
      {!v.teams.length ? <Empty /> : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {v.teams.map((tm) => (
            <li key={tm.id} className="rounded-xl ring-1 ring-slate-200 p-3 flex items-center gap-3" style={{ borderLeft: `6px solid ${tm.color}` }}>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-navy-900 truncate">{tx(tm.name)}</div>
                <div className="text-xs text-slate-500 truncate">{tm.captain ? `${t('captain')}: ${tm.captain} · ` : ''}{v.parts.filter((p) => p.team === tm.id).length} {t('participants_word')} · {pts[tm.id] || 0} {t('pts')}</div>
              </div>
              {canEdit && <IconBtn n="edit" label={t('edit')} on={() => setEdit(tm)} />}
              {canEdit && <DelBtn onDelete={() => del(tm)} />}
            </li>
          ))}
        </ul>
      )}
      {edit !== undefined && <TeamForm tm={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

/* ---------- categories ---------- */
function CatForm({ c, onClose }) {
  const { dispatch, t, toast } = useApp();
  const { ed, v } = useFest();
  const [name, setName] = useState(bi(c?.name));
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!name.en.trim() && !name.ml.trim()) return setErr(t('required'));
    const nm = biOut(name);
    if (v.cats.some((x) => x.id !== c?.id && x.name.en.toLowerCase() === nm.en.toLowerCase())) return setErr(t('dup_name'));
    if (await dispatch({ type: 'FEST_CAT_SAVE', c: { ...(c || {}), id: c?.id || 'fc_' + uid(), ed: ed.id, name: nm, sort: c?.sort ?? v.cats.length } })) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={c ? t('edit_category') : t('add_category')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        <NameFields val={name} set={setName} errEn={err} enLabel={t('category_name_en')} mlLabel={t('category_name_ml')} />
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

export function Categories() {
  const { dispatch, t, tx, toast, canEdit } = useApp();
  const { ed, v } = useFest();
  const [edit, setEdit] = useState(undefined);
  if (!ed) return null;
  const del = async (c) => {
    if (v.programs.some((p) => p.cat === c.id) || v.parts.some((p) => p.cat === c.id)) return toast(t('category_in_use'));
    if (await dispatch({ type: 'FEST_CAT_DEL', id: c.id })) toast(t('removed'));
  };
  return (
    <Card c="p-5">
      <H right={canEdit && <Btn c="!min-h-[38px]" on={() => setEdit(null)}><Icon n="plus" s={15} />{t('add_category')}</Btn>}>{t('categories_t')}</H>
      {!v.cats.length ? <Empty /> : (
        <ul className="divide-y divide-slate-100">
          {v.cats.map((c) => (
            <li key={c.id} className="py-2.5 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-navy-900">{tx(c.name)}</div>
                <div className="text-xs text-slate-500">{v.programs.filter((p) => p.cat === c.id).length} {t('programs_word')} · {v.parts.filter((p) => p.cat === c.id).length} {t('participants_word')}</div>
              </div>
              {canEdit && <IconBtn n="edit" label={t('edit')} on={() => setEdit(c)} />}
              {canEdit && <DelBtn onDelete={() => del(c)} />}
            </li>
          ))}
        </ul>
      )}
      {edit !== undefined && <CatForm c={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

