import { classIds, classOpts, subjects } from '../../lib/school.js';
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { PostList } from '../../components/PostList.jsx';
import { Btn, Card, Field, H, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { TODAY, addDays, uid } from '../../lib/utils.js';

export function Posts() {
  const { state, dispatch, t, tx, toast } = useApp();
  const [editing, setEditing] = useState(null); // the post being edited (✏️), or null for a new one
  const [fl, setFl] = useState("all");
  const blank = { type: "homework", cls: classIds()[0] || "all", sub: subjects()[0] || "", title: "", body: "", link: "", pinned: false, due: addDays(TODAY, 2) };
  const [fm, setFm] = useState(blank);
  const [err, setErr] = useState(false);
  const set = (k, v) => setFm({ ...fm, [k]: v });
  const submit = (e) => {
    e.preventDefault();
    const link = fm.link.trim();
    if (!fm.title.trim() || (link && !/^https?:\/\/\S+$/i.test(link))) {
      setErr(true);
      return;
    }
    const post = { id: editing ? editing.id : uid(), type: fm.type, cls: fm.cls, sub: fm.type === "notice" ? null : fm.sub, title: fm.title.trim(), body: fm.body.trim(), link: link || null, pinned: !!fm.pinned, date: editing ? editing.date : TODAY, due: fm.type === "homework" ? fm.due : null };
    dispatch(editing ? { type: "POST_SAVE", post } : { type: "POST", post });
    setFm({ ...blank, type: fm.type, cls: fm.cls });
    setErr(false);
    toast(editing ? t("saved") : t("posted"));
    setEditing(null);
  };
  const startEdit = (p) => {
    setEditing(p);
    setErr(false);
    setFm({ type: p.type, cls: p.cls, sub: p.sub || subjects()[0] || "", title: tx(p.title), body: tx(p.body), link: p.link || "", pinned: !!p.pinned, due: p.due || addDays(TODAY, 2) });
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { /* ignore */ }
  };
  const cancelEdit = () => { setEditing(null); setFm(blank); setErr(false); };
  const list = state.posts.filter((p) => fl === "all" || p.type === fl || p.cls === fl);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-4 items-start">
      <Card c="p-5 lg:sticky lg:top-24">
        <H right={editing && <button type="button" onClick={cancelEdit} className="text-sm font-semibold text-slate-500 min-h-[32px]">{t("cancel")}</button>}>{editing ? t("edit_post") : t("post")}</H>
        <form onSubmit={submit} className="space-y-3.5">
          <Seg val={fm.type} on={(v) => set("type", v)} opts={[["homework", t("homework")], ["material", t("material")], ["notice", t("notice")]]} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("for_cls")}>
              <select className="fld" value={fm.cls} onChange={(e) => set("cls", e.target.value)}>
                {classIds().map((c) => <option key={c} value={c}>{t("cls" + c)}</option>)}
                <option value="all">{t("whole")}</option>
              </select>
            </Field>
            {fm.type !== "notice" && (
                <Field label={t("subject")}>
                  <select className="fld" value={fm.sub} onChange={(e) => set("sub", e.target.value)}>
                    {subjects().map((k) => (<option key={k} value={k}>{t("sub_" + k)}</option>))}
                  </select>
                </Field>
              )}
          </div>
          <Field label={t("title")} err={err && !fm.title.trim() ? t("required") : null}>
            <input className="fld" value={fm.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label={t("details")}>
            <textarea className="fld" rows="3" value={fm.body} onChange={(e) => set("body", e.target.value)} />
          </Field>
          <Field label={t("link_opt")} err={err && fm.link.trim() && !/^https?:\/\/\S+$/i.test(fm.link.trim()) ? t("link_invalid") : null}>
            <input type="url" inputMode="url" className="fld" placeholder="https://drive.google.com/…" value={fm.link} onChange={(e) => set("link", e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700 min-h-[32px]">
            <input type="checkbox" className="w-4 h-4 accent-navy-700" checked={fm.pinned} onChange={(e) => set("pinned", e.target.checked)} />
            {t("pin_top")}
          </label>
          {fm.type === "homework" && (
              <Field label={t("due_date")}>
                <input type="date" className="fld" value={fm.due} min={editing ? undefined : TODAY} onChange={(e) => set("due", e.target.value)} />
              </Field>
            )}
          <Btn type="submit" c="w-full"><Icon n={editing ? "check" : "plus"} s={16} />{editing ? t("save") : t("post")}</Btn>
        </form>
      </Card>
      <Card c="p-5">
        <div className="mb-4">
          <Seg val={fl} on={setFl} opts={[["all", t("all")], ["homework", t("homework")], ["notice", t("notice")], ...classOpts(t)]} />
        </div>
        <PostList posts={list} canDel onEdit={startEdit} />
      </Card>
    </div>
  );
}
