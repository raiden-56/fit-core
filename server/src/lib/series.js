import { monthKey } from './utils.js';

export function lastMonths(n = 12, from = new Date()) {
  const keys = [];
  for (let i = n - 1; i >= 0; i--) keys.push(monthKey(new Date(from.getFullYear(), from.getMonth() - i, 1)));
  return keys;
}
export const monthLabel = (key) => new Date(`${key}-01T00:00:00`).toLocaleString('en-US', { month: 'short' }) + ` ${key.slice(2, 4)}`;

/** Bucket rows into months. valueFn returns the number to add (default 1 = count). */
export function bucketByMonth(rows, dateField, { months = 12, valueFn = () => 1, keys } = {}) {
  const ks = keys || lastMonths(months);
  const map = Object.fromEntries(ks.map((k) => [k, 0]));
  for (const r of rows) {
    const d = r[dateField];
    if (!d) continue;
    const k = monthKey(new Date(d));
    if (k in map) map[k] += valueFn(r);
  }
  return ks.map((k) => ({ month: monthLabel(k), key: k, value: map[k] }));
}

export function bucketByDay(rows, dateField, days = 14, valueFn = () => 1) {
  const out = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    out.push({ key: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }), value: 0, date: d });
  }
  for (const r of rows) {
    const d = new Date(r[dateField]); d.setHours(0, 0, 0, 0);
    const slot = out.find((o) => o.date.getTime() === d.getTime());
    if (slot) slot.value += valueFn(r);
  }
  return out.map(({ date, ...rest }) => rest);
}
