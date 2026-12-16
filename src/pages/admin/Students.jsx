import { examMax, EXAM_CATS, examCat } from '../../lib/school.js';
import { examSubjects } from '../../store/selectors.js';
import { classOpts } from '../../lib/school.js';
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Remarks } from '../../components/Remarks.jsx';
import { PointsHistory, PointsPanel } from '../../components/points.jsx';
import { FeeBadge, StudentFees } from '../../components/fees.jsx';
import { Avatar, Badge, Btn, Card, Empty, Modal, SBadge, Seg, WaBtn } from '../../components/ui.jsx';
import { useApp, useFmt } from '../../context.js';
import { TODAY, uid } from '../../lib/utils.js';
import { dayMark, dayStat, examRows, examsWith, accountOf } from '../../store/selectors.js';
import { ProgressCardButton } from '../../components/ProgressCard.jsx';
import { StudentForm } from '../../components/StudentForm.jsx';
import { BulkPhotoUpload, QuickPhoto } from '../../components/StudentPhotos.jsx';
import { makeStudentPhoto } from '../../lib/photos.js';
import { ConfirmDelete } from '../../components/ConfirmDelete.jsx';
import { UsersService } from '../../services/usersService.js';
import { addrText, maskAadhaar, waNumber } from '../../lib/students.js';

// "Are you sure you want to delete …?" — removes the student with attendance, marks, fees, points… (admin only)
export function DeleteStudent({ s, onClose, onDone }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const id = s.id;
  const details = [
    [t('del_att'), Object.values(state.attendance).filter((r) => id in r).length],
    [t('del_marks'), Object.values(state.marks).reduce((n, m) => n + Object.keys(m[id] || {}).length, 0)],
    [t('del_pay'), (state.feePays || []).filter((p) => p.sid === id).length],
    [t('del_points'), (state.points || []).filter((p) => p.sid === id).length],
    [t('del_remarks'), state.remarks.filter((r) => r.sid === id).length],
    [t('del_notifs'), (state.notifications || []).filter((x) => x.sid === id).length],
  ];
  const del = async () => {
    const ok = await dispatch({ type: 'STUDENT_DEL', id, photo: s.photo });
    if (!ok) return false;
    if (UsersService.mode === 'local') UsersService.unlinkStudent(id);
    toast(t('student_deleted').replace('{name}', tx(s.name)));
    onDone?.();
    return true;
  };
  return (
    <ConfirmDelete title={t('delete_student')} question={t('confirm_del_student').replace('{name}', `${tx(s.name)} (${t('cls' + s.cls)}, ${t('roll')} ${s.roll})`)}
      details={details} note={t('del_student_note')} confirmLabel={t('delete_student')} onConfirm={del} onClose={onClose} />
  );
}

export function Students() {
  const { state, D, t, tx, canEdit, canManage } = useApp();
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState(null);
  const [delId, setDelId] = useState(null);
  const [cls, setCls] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [bulkPhotos, setBulkPhotos] = useState(false);
  const list = state.students.filter((s) => (cls === "all" || s.cls === cls) && (!q || ((s.name.en || s.name) + ' ' + (s.adm_no || '')).toLowerCase().includes(q.toLowerCase()) || (s.name.ml || "").includes(q) || String(s.roll) === q.trim())).sort((a, b) => a.cls.localeCompare(b.cls) || a.roll - b.roll);
  return (
    <div className="space-y-4">
      <Card c="p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
        <Seg val={cls} on={setCls} opts={[["all", t("all") + ` (${state.students.length})`], ...classOpts(t)]} />
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icon n="search" /></span>
          <input className="fld pl-10" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {canManage && <Btn kind="ghost" c="whitespace-nowrap" on={() => setBulkPhotos(true)}><Icon n="camera" s={16} />{t("bp_button")}</Btn>}
        {canEdit && <Btn on={() => setAdding(true)}><Icon n="plus" s={16} />{t("add_student")}</Btn>}
      </Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
        {list.map((s) => {
            const a = D.attPct(s.id);
            const fe = accountOf(state, s, 'academic');
            return (
              <div key={s.id} className="relative bg-white rounded-2xl border border-slate-200/80 hover:border-navy-300 hover:shadow-md transition">
              {(canEdit || canManage) && (
                <div className="absolute top-2 right-2 flex gap-1 z-10">
                  {canEdit && <button onClick={() => setEditId(s.id)} aria-label={`${t('edit_student')} — ${tx(s.name)}`} title={t('edit_student')} className="w-9 h-9 grid place-items-center rounded-lg text-slate-400 hover:text-navy-700 hover:bg-slate-100"><Icon n="edit" s={16} /></button>}
                  {canManage && <button onClick={() => setDelId(s.id)} aria-label={`${t('delete_student')} — ${tx(s.name)}`} title={t('delete_student')} className="w-9 h-9 grid place-items-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={16} /></button>}
                </div>
              )}
              {canEdit && <QuickPhoto s={s} size={24} c="absolute z-10 top-[46px] left-[46px]" />}
              <button onClick={() => setOpen(s.id)} className={'w-full text-left p-4 flex gap-3 items-center rounded-2xl ' + (canManage ? 'pr-20' : canEdit ? 'pr-12' : '')}>
                <Avatar name={s.name} photo={s.photo} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-navy-900 truncate">{tx(s.name)}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{t("cls" + s.cls)} · {t("roll")} {s.roll}{s.batch ? " · " + s.batch + " " + t("batch_word") : ""}</div>
                  <div className="flex gap-1.5 mt-2 flex-wrap">
                    <Badge k={a == null ? "gray" : a >= 90 ? "green" : a >= 75 ? "yellow" : "red"}>
                      {a == null ? "—" : a + "%"}
                    </Badge>
                    <FeeBadge st={fe.status} />
                  </div>
                </div>
              </button>
              </div>
            );
          })}
      </div>
      {!list.length && (<Empty />)}
      {open && (<StudentProfile sid={open} onClose={() => setOpen(null)} />)}
      {adding && <StudentForm onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); setOpen(id); }} />}
      {editId && D.byId[editId] && <StudentForm student={D.byId[editId]} onClose={() => setEditId(null)} onSaved={() => setEditId(null)} />}
      {delId && D.byId[delId] && <DeleteStudent s={D.byId[delId]} onClose={() => setDelId(null)} />}
      {bulkPhotos && <BulkPhotoUpload onClose={() => setBulkPhotos(false)} />}
    </div>
  );
}

export function StudentProfile({ sid, onClose }) {
  const { state, D, dispatch, t, tx, lang, toast, canEdit, canManage, me } = useApp();
  const [deleting, setDeleting] = useState(false);
  const f = useFmt();
  const s = D.byId[sid];
  const [tab, setTab] = useState("info");
  const [editing, setEditing] = useState(false);
  const [rm, setRm] = useState("");
  if (!s) return null;
  const a = D.attStat(s.id);
  const fe = accountOf(state, s, 'academic');
  const exs = examsWith(state, s.id);
  const onPhoto = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { if (await dispatch({ type: "PHOTO", sid: s.id, data: await makeStudentPhoto(file) })) toast(t("photo_saved")); } catch (x) { toast(t("photo_bad")); }
  };
  const removePhoto = async () => { if (await dispatch({ type: "PHOTO", sid: s.id, data: null })) toast(t("photo_removed")); };
  const priv = (state.private || {})[s.id] || {};
  // Aadhaar: full number only for admin/teachers; everyone else sees the last 4 digits
  const aadhaar = canEdit && priv.aadhaar ? priv.aadhaar.replace(/(\d{4})(?=\d)/g, "$1 ") : maskAadhaar(s.aadhaar_last4);
  const rows = [[t("adm_no"), s.adm_no || "—"], [t("roll"), s.roll], [t("cls"), s.cls], [t("dob"), f.d(s.dob)], [t("blood"), s.blood], [t("aadhaar"), aadhaar], [t("address"), addrText(s, tx) || "—"], [t("prev_school_madrasa"), s.prev_school || "—"]];
  const g = [[t("father"), tx(s.father) || "—"], [t("mother"), tx(s.mother) || "—"], ...(s.guardian ? [[t("guardian"), tx(s.guardian)]] : []), [t("occupation"), tx(s.occupation) || "—"], [t("parent_phone"), s.phone], [t("wa_no"), waNumber(s)], [t("emergency"), [tx(s.emergency?.name), s.emergency?.phone].filter(Boolean).join(" · ") || "—"]];
  const DL = ({ rows: rows2 }) => (
    <dl className="divide-y divide-slate-100">
      {rows2.map(([k, v]) => (
          <div key={k} className="py-2.5 grid grid-cols-[8.5em_1fr] gap-3 text-sm">
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-medium text-slate-800 break-words">{v}</dd>
          </div>
        ))}
    </dl>
  );
  const recent = D.days.slice(-12).reverse();
  return (
    <Modal open={true} wide onClose={onClose} title={t("profile")}>
      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative">
          <Avatar name={s.name} photo={s.photo} size={72} />
          {canEdit && (
            <label className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-navy-700 text-white grid place-items-center cursor-pointer ring-2 ring-white" title={t("change_photo")}>
              <Icon n="camera" s={15} />
              <input type="file" accept="image/*" className="sr-only" onChange={onPhoto} aria-label={t("change_photo")} />
            </label>
          )}
          {canEdit && s.photo && <button type="button" onClick={removePhoto} className="block mx-auto mt-2 text-xs font-semibold text-rose-600 hover:underline">{t("remove_photo")}</button>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl font-extrabold text-navy-900">{tx(s.name)}</div>
          <div className="text-sm text-slate-500">{t("cls" + s.cls)} · {t("roll")} {s.roll}{s.adm_no ? " · " + s.adm_no : ""}</div>
          <div className="flex gap-1.5 mt-2 flex-wrap">
            <Badge k="blue">{t("att_pct")} {a.pct == null ? "—" : a.pct + "%"}</Badge>
            <FeeBadge st={fe.status} />
            {s.batch && (<Badge k="yellow">{s.batch + " " + t("batch_word")}</Badge>)}
          </div>
        </div>
        {canEdit && <Btn kind="ghost" on={() => setEditing(true)}><Icon n="edit" s={16} />{t("edit_student")}</Btn>}
        {canManage && <Btn kind="danger" on={() => setDeleting(true)}><Icon n="trash" s={16} />{t("delete_student")}</Btn>}
      </div>
      <div className="mt-5 mb-4">
        <Seg val={tab} on={setTab} opts={[["info", t("personal")], ["acad", t("history")], ["att", t("n_att")], ["fee", t("fee_status")], ["rem", t("remarks")], ["pts", t("n_ppoints")]]} />
      </div>
      {tab === "info" && (
          <div className="grid sm:grid-cols-2 gap-5">
            <div><h4 className="font-bold text-navy-800 mb-1">{t("personal")}</h4><DL rows={rows} /></div>
            <div>
              <h4 className="font-bold text-navy-800 mb-1">{t("guardians")}</h4>
              <DL rows={g} />
              {canEdit && <div className="mt-3"><WaBtn small phone={waNumber(s)} label="WhatsApp" text={t("greet") + "."} /></div>}
            </div>
            {canEdit && priv.medical && (
              <div className="sm:col-span-2 rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3.5">
                <div className="flex items-center gap-1.5 text-sm font-bold text-amber-900"><Icon n="alert" s={15} />{t("medical")}</div>
                <p className="text-sm text-amber-900 mt-1 whitespace-pre-line">{priv.medical}</p>
              </div>
            )}
          </div>
        )}
      {tab === "acad" && (
          <div className="space-y-5">
            <div className="flex justify-end"><ProgressCardButton primary sids={[s.id]} /></div>
            <ol className="relative border-s-2 border-navy-100 ms-2 space-y-3">
              {s.history.map((h, hi) => (
                  <li key={hi} className="ms-4">
                    <div className="absolute -start-[7px] w-3 h-3 rounded-full bg-navy-500 mt-1.5" />
                    <div className="text-sm font-semibold">{h.year} · {t("cls" + h.cls)}</div>
                    <div className="text-sm text-slate-500">{tx(h.note)}</div>
                  </li>
                ))}
            </ol>
            {EXAM_CATS.map((c) => {
              // Kitab and School results in separate tables (own subjects, %, grades, ranks)
              const ce = exs.filter((e) => examCat(e) === c);
              const cs = [...new Set(ce.flatMap((e) => examSubjects(state, e.id, s.cls)))];
              return (
                <div key={c}>
                  <h4 className="font-bold text-navy-800 mb-1">{t('cat_' + c)}</h4>
                  {!ce.length ? <p className="text-sm text-slate-500">{t('no_results_cat').replace('{x}', t('cat_' + c))}</p> : (
                    <div className="scroll">
                      <table className="w-full text-sm min-w-[520px]">
                        <thead>
                          <tr className="text-left text-slate-500 border-b">
                            {[t("exam"), ...cs.map((k) => t("sub_" + k).slice(0, lang === "ml" ? 6 : 4)), "%", t("grade"), t("rank")].map((h, hi) => (<th key={hi} className="py-2 pr-2 font-semibold">{h}</th>))}
                          </tr>
                        </thead>
                        <tbody>
                          {ce.map((e) => {
                            const r = examRows(state, e.id, s.cls).find((x) => x.s.id === s.id);
                            return (
                              <tr key={e.id} className="border-b border-slate-100">
                                <td className="py-2 pr-2 font-medium">{tx(e.name)}</td>
                                {cs.map((k) => (
                                  <td key={k} className="py-2 pr-2 tabular-nums">{r.sm[k] ?? '—'}<span className="text-slate-400">/{examMax(e, s.cls, k)}</span></td>
                                ))}
                                <td className="py-2 pr-2 tabular-nums font-semibold">{Math.round(r.pct)}</td>
                                <td className="py-2 pr-2">{r.grade}</td>
                                <td className="py-2 pr-2">{r.rank}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      {tab === "att" && (
          <div>
            <div className="grid grid-cols-4 gap-2 mb-4">
              {[["P", a.P], ["L", a.L], ["A", a.A], ["E", a.E]].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-3 text-center">
                    <div className="text-2xl font-extrabold text-navy-900">{v}</div>
                    <SBadge st={k} />
                  </div>
                ))}
            </div>
            <div className="space-y-1.5">
              {recent.map((d) => {
                  const st = dayStat(state, s.id, s.cls, d);
                  return (
                    <div key={d} className="flex items-center gap-3 text-sm">
                      <span className="w-28 shrink-0 text-slate-500">
                        {f.d(d, { weekday: "short", day: "numeric", month: "short" })}
                      </span>
                      <div className="flex gap-1 items-center">
                        {D.dayOf(s.id, d) && <SBadge st={D.dayOf(s.id, d)} />}
                        {!dayMark(state, s.id, s.cls, d) && st.map((v, i) => (
                            <span key={i} title={t("period") + " " + (i + 1)} className={"w-7 h-7 rounded-md grid place-items-center text-[11px] font-bold " + (v === "P" ? "bg-emerald-100 text-emerald-700" : v === "E" ? "bg-sky-100 text-sky-700" : v === "A" ? "bg-rose-100 text-rose-700" : v === "L" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-400")}>
                              {i + 1}
                            </span>
                          ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      {tab === "fee" && (
          <StudentFees s={s} />
        )}
      {tab === "pts" && (
        <div className="space-y-4">
          {canEdit && <PointsPanel s={s} />}
          <PointsHistory sid={s.id} limit={20} />
        </div>
      )}
      {tab === "rem" && (
          <div>
            {canEdit && <div className="flex gap-2 mb-4">
              <input className="fld" value={rm} onChange={(e) => setRm(e.target.value)} placeholder={t("add_remark")} />
              <Btn disabled={!rm.trim()} on={() => {
                  dispatch({ type: "REMARK", r: { id: uid(), sid: s.id, by: me || { en: "Class Teacher", ml: "ക്ലാസ് ടീച്ചർ" }, date: TODAY, text: rm.trim() } });
                  setRm("");
                  toast(t("saved"));
                }}>
                <Icon n="plus" s={16} />
              </Btn>
            </div>}
            <Remarks sid={s.id} />
          </div>
        )}
      {editing && <StudentForm student={s} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      {deleting && <DeleteStudent s={s} onClose={() => setDeleting(false)} onDone={onClose} />}
    </Modal>
  );
}
