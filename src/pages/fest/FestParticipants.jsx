// SPARENZA participants: chest numbers for students (or guests) in teams & categories.
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Badge, Btn, Card, Empty, Field, Modal, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { festView, nextChest } from '../../lib/fest.js';
import { classIds, classOpts } from '../../lib/school.js';
import { uid } from '../../lib/utils.js';
import { DelBtn, IconBtn, NameFields, TeamTag, bi, biOut, useFest } from './common.jsx';

// the category most students of this class already have (to pre-fill)
const usualCat = (v, cls) => {
  const c = {};
  v.parts.filter((p) => p.cls === cls && p.cat).forEach((p) => { c[p.cat] = (c[p.cat] || 0) + 1; });
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
};

function PartForm({ p, onClose }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const { ed, v } = useFest();
  const taken = new Set(v.parts.filter((x) => x.sid && x.id !== p?.id).map((x) => x.sid));
  const [src, setSrc] = useState(p ? (p.sid ? 'student' : 'guest') : 'student');
  const [sid, setSid] = useState(p?.sid || '');
  const [name, setName] = useState(bi(p && !p.sid ? p.name : { en: '', ml: '' }));
  const [team, setTeam] = useState(p?.team || v.teams[0]?.id || '');
  const [cat, setCat] = useState(p?.cat || '');
  const [chest, setChest] = useState(p?.chest || (v.teams[0] ? nextChest(v, v.teams[0].id) : '1'));
  const [chestTouched, setChestTouched] = useState(!!p);
  const [err, setErr] = useState({});
  const stu = state.students.find((s) => s.id === sid);
  const pickStudent = (id) => {
    setSid(id);
    const s = state.students.find((x) => x.id === id);
    if (s && !cat) setCat(usualCat(v, s.cls));
  };
  const pickTeam = (id) => { setTeam(id); if (!chestTouched) setChest(nextChest(v, id)); };
  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (src === 'student' && !stu) er.who = t('required');
    if (src === 'guest' && !name.en.trim() && !name.ml.trim()) er.who = t('required');
    if (!team) er.team = t('required');
    const ch = String(chest).trim();
    if (!ch) er.chest = t('required');
    else if (v.parts.some((x) => x.id !== p?.id && String(x.chest) === ch)) er.chest = t('chest_taken');
    setErr(er);
    if (Object.keys(er).length) return;
    const rec = {
      ...(p || {}), id: p?.id || 'fpp_' + uid(), ed: ed.id, chest: ch, team, cat: cat || null,
      sid: src === 'student' ? stu.id : null, name: src === 'student' ? stu.name : biOut(name), cls: src === 'student' ? stu.cls : null,
    };
    if (await dispatch({ type: 'FEST_PART_SAVE', list: [rec] })) { toast(t('saved')); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={p ? t('edit_participant') : t('add_participant')}>
      <form onSubmit={save} className="space-y-3.5" noValidate>
        {!p && <Seg val={src} on={setSrc} opts={[['student', t('student_word')], ['guest', t('guest_word')]]} />}
        {src === 'student' ? (
          <Field label={t('student_word') + ' *'} err={err.who}>
            <select className="fld" value={sid} onChange={(e) => pickStudent(e.target.value)} disabled={!!p?.sid}>
              <option value="">—</option>
              {classIds().map((c) => (
                <optgroup key={c} label={t('cls' + c)}>
                  {state.students.filter((s) => s.cls === c && (!taken.has(s.id) || s.id === p?.sid)).sort((a, b) => a.roll - b.roll).map((s) => <option key={s.id} value={s.id}>{tx(s.name)} ({s.roll})</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
        ) : <NameFields val={name} set={setName} errEn={err.who} />}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('team_word') + ' *'} err={err.team}>
            <select className="fld" value={team} onChange={(e) => pickTeam(e.target.value)}>{v.teams.map((tm) => <option key={tm.id} value={tm.id}>{tx(tm.name)}</option>)}</select>
          </Field>
          <Field label={t('category')}>
            <select className="fld" value={cat || ''} onChange={(e) => setCat(e.target.value)}><option value="">—</option>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select>
          </Field>
        </div>
        <Field label={t('chest_no') + ' *'} err={err.chest}>
          <input className="fld !w-40 text-lg font-bold tabular-nums" value={chest} onChange={(e) => { setChest(e.target.value.replace(/\s/g, '').slice(0, 10)); setChestTouched(true); }} />
        </Field>
        <p className="text-xs text-slate-500 -mt-2">{t('chest_help')}</p>
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn type="submit">{t('save')}</Btn></div>
      </form>
    </Modal>
  );
}

// add a whole class at once: one team, or spread over all teams in turn; chest numbers continue each team's block
function BulkClass({ onClose }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const { ed, v, fest } = useFest();
  const [cls, setCls] = useState(classIds()[0] || '');
  const [cat, setCat] = useState(() => usualCat(v, classIds()[0]) || v.cats[0]?.id || '');
  const [team, setTeam] = useState('rr');
  const taken = new Set(v.parts.map((x) => x.sid).filter(Boolean));
  const studs = state.students.filter((s) => s.cls === cls && !taken.has(s.id)).sort((a, b) => a.roll - b.roll);
  const add = async () => {
    if (!studs.length || !v.teams.length) return;
    const list = [];
    let parts = [...fest.parts];
    studs.forEach((s, i) => {
      const tm = team === 'rr' ? v.teams[i % v.teams.length].id : team;
      const vv = festView({ ...fest, parts }, ed.id);
      const rec = { id: 'fpp_' + uid(), ed: ed.id, chest: nextChest(vv, tm), team: tm, cat: cat || null, sid: s.id, name: s.name, cls: s.cls };
      list.push(rec); parts = [...parts, rec];
    });
    if (await dispatch({ type: 'FEST_PART_SAVE', list })) { toast(t('bulk_added_parts').replace('{n}', list.length)); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={t('add_class_bulk')}>
      <div className="space-y-3.5">
        <div><div className="text-sm font-semibold text-slate-700 mb-1.5">{t('cls')}</div><Seg val={cls} on={(c) => { setCls(c); setCat(usualCat(v, c) || cat); }} opts={classOpts(t)} /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('category')}><select className="fld" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">—</option>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select></Field>
          <Field label={t('team_word')}><select className="fld" value={team} onChange={(e) => setTeam(e.target.value)}><option value="rr">{t('spread_teams')}</option>{v.teams.map((tm) => <option key={tm.id} value={tm.id}>{tx(tm.name)}</option>)}</select></Field>
        </div>
        <p className="text-sm text-slate-600">{studs.length ? t('bulk_class_preview').replace('{n}', studs.length) : t('bulk_class_none')}</p>
        <div className="flex justify-end gap-2"><Btn kind="ghost" on={onClose}>{t('cancel')}</Btn><Btn on={add} disabled={!studs.length || !v.teams.length}><Icon n="userPlus" s={16} />{t('add_n').replace('{n}', studs.length)}</Btn></div>
      </div>
    </Modal>
  );
}

export function Participants() {
  const { dispatch, t, tx, toast, canEdit } = useApp();
  const { ed, v } = useFest();
  const [q, setQ] = useState('');
  const [team, setTeam] = useState('all');
  const [cat, setCat] = useState('all');
  const [edit, setEdit] = useState(undefined);
  const [bulk, setBulk] = useState(false);
  const regs = useMemo(() => { const c = {}; v.entries.forEach((e) => { c[e.part] = (c[e.part] || 0) + 1; }); return c; }, [v]);
  if (!ed) return null;
  const list = v.parts.filter((p) => (team === 'all' || p.team === team) && (cat === 'all' || p.cat === cat)
    && (!q || String(p.chest).includes(q) || `${p.name?.en} ${p.name?.ml}`.toLowerCase().includes(q.toLowerCase())));
  const del = async (p) => { if (await dispatch({ type: 'FEST_PART_DEL', id: p.id })) toast(t('removed')); };
  return (
    <div className="space-y-4">
      <Card c="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="text-sm text-slate-600"><b className="text-navy-900">{v.parts.length}</b> {t('participants_word')}</div>
          {canEdit && (
            <div className="flex gap-2 flex-wrap">
              <Btn kind="ghost" on={() => setBulk(true)} disabled={!v.teams.length}><Icon n="users" s={16} />{t('add_class_bulk')}</Btn>
              <Btn on={() => setEdit(null)} disabled={!v.teams.length}><Icon n="plus" s={16} />{t('add_participant')}</Btn>
            </div>
          )}
        </div>
        {!v.teams.length && <p className="text-sm text-amber-700">{t('need_team_first')}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" s={16} /></span><input className="fld pl-10" placeholder={t('search_name_chest')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search_name_chest')} /></div>
          <select className="fld" value={team} onChange={(e) => setTeam(e.target.value)} aria-label={t('team_word')}><option value="all">{t('all_teams')}</option>{v.teams.map((tm) => <option key={tm.id} value={tm.id}>{tx(tm.name)}</option>)}</select>
          <select className="fld" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t('category')}><option value="all">{t('all_categories')}</option>{v.cats.map((c) => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select>
        </div>
      </Card>
      <Card c="overflow-hidden">
        {!list.length ? <div className="p-6"><Empty /></div> : (
          <ul className="divide-y divide-slate-100">
            {list.map((p) => (
              <li key={p.id} className="px-4 py-2.5 flex items-center gap-3 flex-wrap">
                <span className="w-14 h-11 rounded-xl grid place-items-center font-extrabold tabular-nums text-white shrink-0" style={{ background: v.team[p.team]?.color || '#64748b' }}>{p.chest}</span>
                <div className="min-w-0 flex-1 basis-48">
                  <div className="font-semibold text-navy-900 truncate">{tx(p.name)}</div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">{p.cls ? <span>{t('cls' + p.cls)}</span> : <Badge k="violet">{t('guest_word')}</Badge>}<span>{tx(v.cat[p.cat]?.name) || '—'}</span><span>{regs[p.id] || 0} {t('programs_word')}</span></div>
                </div>
                <TeamTag team={v.team[p.team]} />
                {canEdit && <IconBtn n="edit" label={t('edit')} on={() => setEdit(p)} />}
                {canEdit && <DelBtn onDelete={() => del(p)} label={t('delete_participant')} />}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {edit !== undefined && <PartForm p={edit} onClose={() => setEdit(undefined)} />}
      {bulk && <BulkClass onClose={() => setBulk(false)} />}
    </div>
  );
}
