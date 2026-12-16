// Student photos: the quick camera button on a student card, and Bulk Upload Photos (by roll number).
// Every picture is made into a 200 × 200 JPEG data URL first (src/lib/photos.js), so there is no storage
// bucket to set up and photos work offline like the rest of the data.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Avatar, Btn, Modal, Seg } from './ui.jsx';
import { useApp } from '../context.js';
import { classIds, classOpts } from '../lib/school.js';
import { makeStudentPhoto, matchPhotos } from '../lib/photos.js';

/* 📷 on a student card / profile: choose a picture → saved at once */
export function QuickPhoto({ s, c = '', size = 30 }) {
  const { dispatch, t, tx, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const data = await makeStudentPhoto(file);
      const ok = await dispatch({ type: 'PHOTO', sid: s.id, data });
      if (ok) toast(t('photo_saved'));
    } catch (x) { toast(t('photo_bad')); }
    setBusy(false);
  };
  return (
    <label className={'rounded-full bg-navy-700 text-white grid place-items-center cursor-pointer ring-2 ring-white hover:bg-navy-800 ' + c} style={{ width: size, height: size }}
      title={s.photo ? t('change_photo') : t('upload_photo')}>
      <Icon n={busy ? 'refresh' : 'camera'} s={Math.round(size * 0.5)} c={busy ? 'animate-spin' : ''} />
      <input type="file" accept="image/*" className="sr-only" onChange={pick} disabled={busy} aria-label={`${s.photo ? t('change_photo') : t('upload_photo')} — ${tx(s.name)}`} />
    </label>
  );
}

const REASON = { no_roll: 'bp_r_no_roll', need_class: 'bp_r_need_class', other_class: 'bp_r_other_class', no_student: 'bp_r_no_student', duplicate: 'bp_r_duplicate', not_image: 'bp_r_not_image' };

/* Bulk Upload Photos: choose a class (or all), pick many pictures, check the matches, save */
export function BulkPhotoUpload({ onClose }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const ids = classIds();
  const [target, setTarget] = useState('all');
  const [files, setFiles] = useState([]);
  const [prepared, setPrepared] = useState({}); // key → data URL | 'error'
  const [manual, setManual] = useState({});     // key → student id (picked by hand) | '' (left out)
  const [skip, setSkip] = useState({});         // key → true (matched, but left out)
  const [saving, setSaving] = useState(null);   // { done, total, failed }
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  // make the 200 × 200 versions (one after another, so a phone doesn't run out of memory)
  useEffect(() => {
    let alive = true;
    (async () => {
      for (let i = 0; i < files.length; i++) {
        const key = i + ':' + files[i].name;
        if (prepared[key]) continue;
        let v;
        try { v = await makeStudentPhoto(files[i]); } catch (e) { v = 'error'; }
        if (!alive) return;
        setPrepared((o) => ({ ...o, [key]: v }));
      }
    })();
    return () => { alive = false; };
  }, [files]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => Object.fromEntries(state.students.map((s) => [s.id, s])), [state.students]);
  const rows = useMemo(() => {
    const m = matchPhotos(files, state.students, target, ids);
    const seen = new Set();
    return m.map((r) => {
      const bad = prepared[r.key] === 'error';
      let sid = r.sid;
      let reason = bad ? 'not_image' : r.reason;
      if (sid && seen.has(sid)) { sid = null; reason = 'duplicate'; } // two files for one student: the first is used
      if (sid) seen.add(sid);
      return { ...r, sid, reason, auto: !!sid, bad };
    });
  }, [files, state.students, target, prepared]); // eslint-disable-line react-hooks/exhaustive-deps

  const finalSid = (r) => (r.bad ? null : r.auto ? (skip[r.key] ? null : r.sid) : manual[r.key] || null);
  const matched = rows.filter((r) => r.auto);
  const unmatched = rows.filter((r) => !r.auto);
  const toSave = rows.filter((r) => finalSid(r) && prepared[r.key] && prepared[r.key] !== 'error');
  const readyCount = Object.keys(prepared).length;
  const preparing = files.length > 0 && readyCount < files.length;
  const takenBy = {};
  rows.forEach((r) => { const sid = finalSid(r); if (sid) (takenBy[sid] ||= []).push(r.key); });
  const studentsFor = state.students.filter((s) => target === 'all' || s.cls === target).sort((a, b) => a.cls.localeCompare(b.cls, undefined, { numeric: true }) || a.roll - b.roll);

  const choose = (list) => {
    const arr = [...list].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name));
    setFiles(arr); setPrepared({}); setManual({}); setSkip({}); setSaving(null);
  };
  const save = async () => {
    const list = toSave.filter((r) => (takenBy[finalSid(r)] || [])[0] === r.key); // one photo per student
    let done = 0; let failed = 0;
    setSaving({ done, total: list.length, failed });
    for (const r of list) {
      const ok = await dispatch({ type: 'PHOTO', sid: finalSid(r), data: prepared[r.key] });
      if (ok) done++; else failed++;
      setSaving({ done: done + failed, total: list.length, failed });
    }
    toast(t('bp_saved_n').replace('{n}', done) + (failed ? ` · ${failed} ${t('bp_failed')}` : ''));
    if (!failed) onClose();
  };
  const label = (s) => `${t('cls' + s.cls)} · ${t('roll')} ${s.roll} · ${tx(s.name)}`;
  const thumb = (r) => (prepared[r.key] && prepared[r.key] !== 'error'
    ? <img src={prepared[r.key]} alt="" className="w-14 h-14 rounded-xl object-cover ring-1 ring-slate-200 shrink-0" />
    : <span className="w-14 h-14 rounded-xl bg-slate-100 grid place-items-center text-slate-400 shrink-0">{r.bad ? <Icon n="alert" s={18} /> : <Icon n="refresh" s={16} c="animate-spin" />}</span>);

  return (
    <Modal open wide onClose={saving && saving.done < saving.total ? () => {} : onClose} title={t('bp_title')}>
      <div className="space-y-4">
        <div>
          <div className="text-sm font-semibold text-slate-700 mb-1.5">{t('bp_class')}</div>
          <Seg val={target} on={setTarget} opts={[['all', t('all_classes')], ...classOpts(t)]} />
        </div>
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files); }}
          className={'rounded-2xl border-2 border-dashed p-5 text-center transition ' + (drag ? 'border-navy-500 bg-navy-50' : 'border-slate-300 bg-slate-50')}>
          <Icon n="camera" s={26} c="mx-auto text-navy-600" />
          <div className="mt-2 font-semibold text-navy-900">{files.length ? t('bp_chosen_n').replace('{n}', files.length) : t('bp_drop')}</div>
          <p className="text-xs text-slate-500 mt-1">{target === 'all' ? t('bp_names_all') : t('bp_names_cls').replace('{c}', t('cls' + target))}</p>
          <Btn kind="ghost" c="mt-3" on={() => inputRef.current?.click()}><Icon n="plus" s={16} />{files.length ? t('bp_choose_again') : t('bp_choose')}</Btn>
          <input ref={inputRef} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { choose(e.target.files); e.target.value = ''; }} aria-label={t('bp_choose')} />
        </div>
        {preparing && <div className="text-sm text-slate-600 flex items-center gap-2"><Icon n="refresh" s={14} c="animate-spin" />{t('bp_preparing')} {readyCount}/{files.length}</div>}

        {files.length > 0 && (
          <>
            <section>
              <h4 className="font-bold text-navy-900 mb-2 flex items-center gap-2"><Icon n="check" s={16} />{t('bp_matched')} ({matched.filter((r) => !skip[r.key]).length})</h4>
              {!matched.length ? <p className="text-sm text-slate-500">{t('bp_none_matched')}</p> : (
                <ul className="grid sm:grid-cols-2 gap-2">
                  {matched.map((r) => {
                    const s = byId[r.sid];
                    const off = !!skip[r.key];
                    return (
                      <li key={r.key} className={'min-w-0 flex items-center gap-2 sm:gap-3 rounded-xl ring-1 p-2 ' + (off ? 'ring-slate-200 opacity-50' : 'ring-emerald-200 bg-emerald-50/50')}>
                        {thumb(r)}
                        <span className="hidden sm:inline text-slate-400"><Icon n="chevR" s={14} /></span>
                        <span className="hidden sm:block shrink-0"><Avatar name={s.name} photo={s.photo} size={32} /></span>
                        <span className="flex-1 min-w-0 text-sm">
                          <span className="block font-semibold truncate">{t('roll')} {s.roll} → {tx(s.name)}</span>
                          <span className="block text-xs text-slate-500 truncate">{t('cls' + s.cls)} · {r.file.name}{s.photo ? ' · ' + t('bp_replaces') : ''}</span>
                        </span>
                        <input type="checkbox" className="shrink-0 w-5 h-5 accent-emerald-600" checked={!off} onChange={() => setSkip((o) => ({ ...o, [r.key]: !off }))} aria-label={`${t('bp_include')} ${r.file.name}`} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            {unmatched.length > 0 && (
              <section>
                <h4 className="font-bold text-amber-800 mb-1 flex items-center gap-2"><Icon n="alert" s={16} />{t('bp_unmatched')} ({unmatched.length})</h4>
                <p className="text-xs text-slate-500 mb-2">{t('bp_unmatched_help')}</p>
                <ul className="grid sm:grid-cols-2 gap-2">
                  {unmatched.map((r) => (
                    <li key={r.key} className="min-w-0 flex items-center gap-2 sm:gap-3 rounded-xl ring-1 ring-amber-200 bg-amber-50/50 p-2">
                      {thumb(r)}
                      <span className="flex-1 min-w-0 text-sm">
                        <span className="block font-semibold truncate">{r.file.name}</span>
                        <span className="block text-xs text-amber-800">{t(REASON[r.reason] || 'bp_r_no_roll')}</span>
                        {!r.bad && (
                          <select className="fld !min-h-[36px] !py-1 text-sm mt-1" value={manual[r.key] || ''} onChange={(e) => setManual((o) => ({ ...o, [r.key]: e.target.value }))} aria-label={`${t('bp_pick')} — ${r.file.name}`}>
                            <option value="">{t('bp_pick')}</option>
                            {studentsFor.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
                          </select>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {Object.values(takenBy).some((l) => l.length > 1) && <p className="text-xs text-amber-800">{t('bp_two_for_one')}</p>}
          </>
        )}

        {saving && (
          <div>
            <div className="flex justify-between text-sm font-semibold text-navy-900 mb-1"><span>{t('bp_saving')}</span><span>{saving.done}/{saving.total}</span></div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={saving.total} aria-valuenow={saving.done}>
              <div className="h-full bg-emerald-500 transition-all" style={{ width: (saving.total ? (saving.done / saving.total) * 100 : 0) + '%' }} />
            </div>
          </div>
        )}
        <div className="flex justify-between items-center gap-2 flex-wrap pt-1">
          <span className="text-xs text-slate-500">{t('bp_size_note')}</span>
          <span className="flex gap-2">
            <Btn kind="ghost" on={onClose} disabled={!!saving && saving.done < saving.total}>{t('cancel')}</Btn>
            <Btn disabled={!toSave.length || preparing || (!!saving && saving.done < saving.total)} on={save}><Icon n="check" s={16} />{t('bp_save_all')} ({Object.keys(takenBy).length})</Btn>
          </span>
        </div>
      </div>
    </Modal>
  );
}
