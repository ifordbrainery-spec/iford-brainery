import { classIds, classOpts, subjects } from '../../lib/school.js';
import { useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { PostList } from '../../components/PostList.jsx';
import { Btn, Card, Field, H, Seg } from '../../components/ui.jsx';
import { useApp } from '../../context.js';
import { TODAY, addDays, uid } from '../../lib/utils.js';

export function Posts() {
  const { state, dispatch, t, toast } = useApp();
  const [fl, setFl] = useState("all");
  const blank = { type: "homework", cls: classIds()[0] || "all", sub: subjects()[0] || "", title: "", body: "", due: addDays(TODAY, 2) };
  const [fm, setFm] = useState(blank);
  const [err, setErr] = useState(false);
  const set = (k, v) => setFm({ ...fm, [k]: v });
  const submit = (e) => {
    e.preventDefault();
    if (!fm.title.trim()) {
      setErr(true);
      return;
    }
    dispatch({ type: "POST", post: { id: uid(), type: fm.type, cls: fm.cls, sub: fm.type === "notice" ? null : fm.sub, title: fm.title.trim(), body: fm.body.trim(), date: TODAY, due: fm.type === "homework" ? fm.due : null } });
    setFm({ ...blank, type: fm.type, cls: fm.cls });
    setErr(false);
    toast(t("posted"));
  };
  const list = state.posts.filter((p) => fl === "all" || p.type === fl || p.cls === fl);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-4 items-start">
      <Card c="p-5 lg:sticky lg:top-24">
        <H>{t("post")}</H>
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
          {fm.type === "homework" && (
              <Field label={t("due_date")}>
                <input type="date" className="fld" value={fm.due} min={TODAY} onChange={(e) => set("due", e.target.value)} />
              </Field>
            )}
          <Btn type="submit" c="w-full"><Icon n="plus" s={16} />{t("post")}</Btn>
        </form>
      </Card>
      <Card c="p-5">
        <div className="mb-4">
          <Seg val={fl} on={setFl} opts={[["all", t("all")], ["homework", t("homework")], ["notice", t("notice")], ...classOpts(t)]} />
        </div>
        <PostList posts={list} canDel />
      </Card>
    </div>
  );
}
