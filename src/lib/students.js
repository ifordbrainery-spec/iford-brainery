// Student record helpers: address formatting, Aadhaar validation & masking, WhatsApp number.

// Structured address {house, place, post, district, pin} → one line. Falls back to the older
// bilingual `address` text.
export function addrText(s, tx) {
  const a = s.addr || {};
  const parts = [a.house, a.place, a.post && (a.post.match(/p\.?o/i) ? a.post : a.post + ' P.O.'), a.district, a.pin].filter((x) => x && String(x).trim());
  return parts.length ? parts.join(', ') : tx(s.address);
}

export const waNumber = (s) => s.whatsapp || s.phone;

// Aadhaar numbers carry a Verhoeff check digit; this catches most typing mistakes.
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export function validAadhaar(v) {
  const n = String(v).replace(/\s/g, '');
  if (!/^[2-9]\d{11}$/.test(n)) return false;
  let c = 0;
  [...n].reverse().forEach((ch, i) => { c = D[c][P[i % 8][+ch]]; });
  return c === 0;
}
export const formatAadhaar = (v) => String(v || '').replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 ');
export const maskAadhaar = (last4) => (last4 ? 'XXXX XXXX ' + last4 : '—');
