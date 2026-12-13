// Turns a notification {kind, data} into text in the active language.
// The database stores only kind + data, so every parent sees it in their own language.
import { examCat, findExam, findFeeCat, findPointCat } from './school.js';
import { money } from './utils.js';

export function notifText(n, { t, tx, f, name }) {
  const d = n.data || {};
  switch (n.kind) {
    case 'points': {
      const cat = findPointCat(d.cat);
      const sign = d.delta > 0 ? '+' : '−';
      return {
        tone: d.delta > 0 ? 'green' : 'red', icon: d.delta > 0 ? 'star' : 'alertc',
        title: `${name}: ${sign}${Math.abs(d.delta)} ${t('pts')}`,
        body: [d.reason || tx(d.title) || (cat ? tx(cat.title) : ''), f.d(d.date)].filter(Boolean).join(' · '),
      };
    }
    case 'remark':
      return { tone: 'blue', icon: 'msg', title: `${t('nt_remark')} — ${name}`, body: `“${tx(d.text)}”${d.by ? ' — ' + tx(d.by) : ''}` };
    case 'marks': {
      const e = findExam(d.exam);
      const score = d.count ? ` · ${t('total')} ${d.total}` : '';
      return { tone: 'blue', icon: 'chart', title: `${t('nt_marks')} — ${name}`, body: (e ? `${t('cat_' + examCat(e))} · ${tx(e.name)}` : d.exam) + score };
    }
    case 'attendance': {
      const parts = [];
      const ps = (l) => (l.includes(0) ? t('full_day') : `${t('period')} ${l.join(', ')}`);
      if (d.absent?.length) parts.push(`${t('absent')}: ${ps(d.absent)}`);
      if (d.late?.length) parts.push(`${t('late')}: ${ps(d.late)}`);
      return {
        tone: d.absent?.length ? 'red' : 'yellow', icon: 'calendar',
        title: `${name} — ${d.absent?.length ? t('nt_absent') : t('nt_late')}`,
        body: `${f.d(d.date)} · ${parts.join(' · ')}`,
      };
    }
    case 'fee': {
      // installment of the Academic Fee / SPARENZA Fest Fund (upgrade 013): { fee, amount, receipt, date }
      if (d.fee) return { tone: 'green', icon: 'receipt', title: `${t('nt_fee')} — ${name}`, body: `${money(d.amount)} · ${t('fk_' + d.fee)}${d.receipt ? ' · ' + d.receipt : ''}` };
      // older data: items [{cat, month}] or months [...]
      const items = d.items || (d.months || []).map((m) => ({ cat: 'tuition', month: m }));
      const label = (x) => {
        const c = findFeeCat(x.cat);
        if (x.month === 'once') return c ? tx(c.name) : x.cat;
        return (x.cat !== 'tuition' && c ? tx(c.name) + ' ' : '') + f.m(x.month);
      };
      return { tone: 'green', icon: 'receipt', title: `${t('nt_fee')} — ${name}`, body: `${money(d.amount)} · ${items.map(label).join(', ')} · ${d.receipt}` };
    }
    default:
      return { tone: 'gray', icon: 'bell', title: name, body: '' };
  }
}

export const notifShareText = (txt, t) => `${txt.title}\n${txt.body}\n— ${t('app')}`;
