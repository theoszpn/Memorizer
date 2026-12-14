/* Small pure helpers: ids, numbers, dates and durations. (no DOM) */

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const pickRandom = arr => arr[Math.floor(Math.random() * arr.length)];
export const fmtNum = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function dayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function yesterdayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }
export function fmtDur(ms) {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), r = s % 60;
  if (m === 0) return `${r} s`;
  if (m >= 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return r ? `${m} min ${r} s` : `${m} min`;
}
export const fmtClock = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function ago(ts) {
  if (!ts) return 'not rehearsed yet';
  const days = Math.round((new Date(dayKey()) - new Date(dayKey(new Date(ts)))) / 86400000);
  return days <= 0 ? 'rehearsed today' : days === 1 ? 'rehearsed yesterday' : `rehearsed ${days} days ago`;
}
