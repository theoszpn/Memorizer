/* Game layer: applause (stored as xp) and the daily rehearsal streak. */

import { dayKey, yesterdayKey } from './helpers.js';
import { data } from './store.js';
import { curText } from './session.js';
import { toast } from './ui/common.js';

export function addXP(n) {
  data.xp += n;
  const t = curText();
  if (t && t.progress) t.progress.xpEarned += n;
}
// A day counts for the streak as soon as one level is completed
export function markPracticed() {
  const s = data.streak, today = dayKey();
  if (s.lastDay !== today) {
    s.count = s.lastDay === yesterdayKey() ? s.count + 1 : 1;
    s.lastDay = today;
    if (s.count > 1) toast(`${s.count}-day rehearsal streak`);
  }
  const t = curText();
  if (t) t.lastPracticed = Date.now();
}
export const shownStreak = () => [dayKey(), yesterdayKey()].includes(data.streak.lastDay) ? data.streak.count : 0;
