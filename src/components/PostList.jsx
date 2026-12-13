// Notices, homework and study material (with optional link and pin). Pinned items come first.
import { Icon } from './Icon.jsx';
import { Badge, Empty } from './ui.jsx';
import { useConfirm } from './ConfirmDelete.jsx';
import { useApp, useFmt } from '../context.js';
import { TODAY } from '../lib/utils.js';

export const sortPosts = (posts) => [...posts].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date)));
// posts a family should see: their class or the whole institution
export const postsFor = (posts, cls, types) => sortPosts(posts.filter((p) => (p.cls === 'all' || p.cls === cls) && (!types || types.includes(p.type))));

const safeLink = (u) => (/^https?:\/\//i.test(u || '') ? u : null);

export function PostList({ posts, canDel, sid, onEdit }) {
  const { state, dispatch, t, tx, toast } = useApp();
  const f = useFmt();
  const [ask, confirmDialog] = useConfirm();
  if (!posts.length) return <Empty />;
  const del = (p) => ask(`${t('del')} ${t(p.type).toLowerCase()} “${tx(p.title)}”?`, async () => {
    const ok = await dispatch({ type: 'DEL_POST', id: p.id });
    if (ok) toast(t('removed'));
    return !!ok;
  }, { title: t('del_post_t') });
  const ic = { homework: 'book', notice: 'megaphone', material: 'file' };
  const col = { homework: 'bg-navy-50 text-navy-600', notice: 'bg-amber-50 text-amber-700', material: 'bg-teal-50 text-teal-700' };
  return (
    <ul className="space-y-3">
      {sortPosts(posts).map((p) => {
        const done = sid && state.done[sid + '|' + p.id];
        const link = safeLink(p.link);
        return (
          <li key={p.id} className={'flex gap-3 rounded-xl border p-3.5 ' + (p.pinned ? 'border-amber-200 bg-amber-50/40' : 'border-slate-100')}>
            {sid && p.type === 'homework' ? (
              <button onClick={() => dispatch({ type: 'DONE', sid, pid: p.id })} aria-label={t('save')} className={'w-10 h-10 shrink-0 rounded-xl grid place-items-center ring-1 ring-inset ' + (done ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white ring-slate-300 text-transparent')}>
                <Icon n="check" s={18} />
              </button>
            ) : (
              <span className={'w-10 h-10 shrink-0 rounded-xl grid place-items-center ' + col[p.type]}><Icon n={ic[p.type]} s={18} /></span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                {p.pinned && <Badge k="yellow"><Icon n="pin" s={11} />{t('pinned')}</Badge>}
                <Badge k={p.type === 'notice' ? 'yellow' : 'blue'}>{t(p.type)}</Badge>
                <Badge>{p.cls === 'all' ? t('whole') : t('cls' + p.cls)}</Badge>
                {p.sub && <span className="text-xs text-slate-500 font-medium">{t('sub_' + p.sub)}</span>}
              </div>
              <div className={'font-semibold text-slate-800 ' + (done ? 'line-through text-slate-400' : '')}>{tx(p.title)}</div>
              {tx(p.body) && <p className="text-sm text-slate-600 mt-0.5 whitespace-pre-line">{tx(p.body)}</p>}
              {link && (
                <a href={link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white ring-1 ring-slate-200 px-3 min-h-[36px] text-sm font-semibold text-navy-700 hover:bg-slate-50 max-w-full">
                  <Icon n="link" s={14} /><span className="truncate">{t('open_link')}</span>
                </a>
              )}
              <div className="text-xs text-slate-500 mt-1.5">
                {f.d(p.date)}
                {p.due ? <span> · <span className={p.due < TODAY ? 'text-rose-600 font-semibold' : 'font-semibold text-navy-700'}>{t('due_date')}: {f.d(p.due)}</span></span> : ''}
              </div>
            </div>
            {canDel && (
              <div className="flex flex-col gap-1 shrink-0">
                <button onClick={() => dispatch({ type: 'POST_PIN', id: p.id, pinned: !p.pinned })} aria-label={p.pinned ? t('unpin') : t('pin')} title={p.pinned ? t('unpin') : t('pin')} className={'w-10 h-10 grid place-items-center rounded-xl ' + (p.pinned ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50')}><Icon n="pin" s={16} /></button>
                {onEdit && <button onClick={() => onEdit(p)} aria-label={`${t('edit')} — ${tx(p.title)}`} title={t('edit')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-400 hover:text-navy-700 hover:bg-navy-50"><Icon n="edit" s={16} /></button>}
                <button onClick={() => del(p)} aria-label={`${t('del')} — ${tx(p.title)}`} title={t('del')} className="w-10 h-10 grid place-items-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Icon n="trash" s={17} /></button>
              </div>
            )}
          </li>
        );
      })}
      {confirmDialog}
    </ul>
  );
}
