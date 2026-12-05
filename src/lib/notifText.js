// Turns a notification {kind, data} into text in the active language.
// The database stores only kind + data, so every parent sees it in their own language.
import { EXAMS, POINT_CAT } from '../data/constants.js';
import { money } from './utils.js';

export function notifText(n, { t, tx, f, name }) {
  const d = n.data || {};
  switch (n.kind) {
    case 'points': {
      const cat = POINT_CAT[d.cat];
      const sign = d.delta > 0 ? '+' : '−';
      return {
        tone: d.delta > 0 ? 'green' : 'red', icon: cat?.icon || (d.delta > 0 ? 'plus' : 'minus'),
        title: `${name}: ${sign}${Math.abs(d.delta)} ${t('pts')}`,
        body: [d.reason || (cat ? tx(cat.name) : ''), f.d(d.date)].filter(Boolean).join(' · '),
      };
    }
    case 'remark':
      return { tone: 'blue', icon: 'msg', title: `${t('nt_remark')} — ${name}`, body: `“${tx(d.text)}”${d.by ? ' — ' + tx(d.by) : ''}` };
    case 'marks': {
      const e = EXAMS.find((x) => x.id === d.exam);
      const score = d.count ? ` · ${t('total')} ${d.total}${e ? '/' + d.count * e.max : ''}` : '';
      return { tone: 'blue', icon: 'chart', title: `${t('nt_marks')} — ${name}`, body: (e ? tx(e.name) : d.exam) + score };
    }
    case 'attendance': {
      const parts = [];
      if (d.absent?.length) parts.push(`${t('absent')}: ${t('period')} ${d.absent.join(', ')}`);
      if (d.late?.length) parts.push(`${t('late')}: ${t('period')} ${d.late.join(', ')}`);
      return {
        tone: d.absent?.length ? 'red' : 'yellow', icon: 'calendar',
        title: `${name} — ${d.absent?.length ? t('nt_absent') : t('nt_late')}`,
        body: `${f.d(d.date)} · ${parts.join(' · ')}`,
      };
    }
    case 'fee':
      return { tone: 'green', icon: 'receipt', title: `${t('nt_fee')} — ${name}`, body: `${money(d.amount)} · ${(d.months || []).map(f.m).join(', ')} · ${d.receipt}` };
    default:
      return { tone: 'gray', icon: 'bell', title: name, body: '' };
  }
}

export const notifShareText = (txt, t) => `${txt.title}\n${txt.body}\n— ${t('app')}`;
