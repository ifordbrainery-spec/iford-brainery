export const pad = (n) => String(n).padStart(2, "0");

export const ds = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseD = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const TODAY = ds(/* @__PURE__ */ new Date());

export const addDays = (s, n) => {
  const d = parseD(s);
  d.setDate(d.getDate() + n);
  return ds(d);
};

export const uid = () => Math.random().toString(36).slice(2, 9);

export function rng(seed) {
  return function() {
    seed |= 0;
    seed = seed + 1831565813 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const waLink = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

// The institution's working week: Saturday – Thursday. Friday is the weekly holiday.
// Weekday numbers follow JavaScript's Date#getDay (0 = Sunday … 6 = Saturday).
export const WORK_DAYS = [6, 0, 1, 2, 3, 4]; // Sat, Sun, Mon, Tue, Wed, Thu — in this order
export const HOLIDAY_WD = 5;                  // Friday
export const isHoliday = (s) => parseD(s).getDay() === HOLIDAY_WD;
