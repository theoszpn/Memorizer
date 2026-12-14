/* Levels: units (full text, section, chain), hidden sets, choosing the words to hide. (no DOM) */

import { STOP_WORDS } from './config.js';
import { shuffle } from './helpers.js';
import { save } from './store.js';
import { computeSections } from './text.js';

export const level = u => u.batches.length;
export const hiddenCount = u => u.batches.reduce((n, b) => n + b.length, 0);
export const hiddenSet = u => new Set(u.batches.flat());
export function textPct(t) {
  const p = t.progress;
  if (!p) return 0;
  if (p.mastered) return 1;
  const sum = p.units.reduce((s, u) => s + (u.done ? 1 : hiddenCount(u) / Math.max(1, u.to - u.from)), 0);
  return sum / p.units.length;
}

function newUnit(type, label, from, to) {
  return { type, label, from, to, batches: [], peeked: [], hinted: [], peeks: 0, hearts: 3, done: false };
}
// Units in chunk mode: S1, S2, chain 1–2, S3, chain 1–3, ... ending with the full text
export function buildProgress(t, words, old) {
  const secs = t.settings.chunk ? computeSections(words) : [[0, words.length]];
  const units = [];
  if (secs.length <= 1) units.push(newUnit('full', 'Full text', 0, words.length));
  else secs.forEach((s, k) => {
    units.push(newUnit('section', String(k + 1), s[0], s[1]));
    if (k > 0) units.push(newUnit('chain', `1–${k + 1}`, 0, s[1]));
  });
  return { units, current: 0, mastered: false, masteredCount: old ? old.masteredCount || 0 : 0,
    timeSpent: 0, totalPeeks: 0, levelsDone: 0, xpEarned: 0, chunk: !!t.settings.chunk, wordCount: words.length };
}
// Rebuild a text's progress if it's missing or no longer matches its words (e.g. after an edit)
export function ensureProgress(t, words) {
  const p = t.progress;
  if (!p || p.wordCount !== words.length || p.chunk !== !!t.settings.chunk || !Array.isArray(p.units) || !p.units.length) {
    t.progress = buildProgress(t, words, p);
    save();
  }
}
export const hasProgress = t => !!(t.progress && t.progress.units.some(u => u.batches.length || u.done));
const isSmall = core => { const c = core.toLowerCase(); return c.length <= 3 || STOP_WORDS.has(c); };
export function pickWords(words, candidates, k, style) {
  const shuffled = shuffle([...candidates]);
  if (style === 'random') return shuffled.slice(0, k);
  const small = shuffled.filter(i => isSmall(words[i].core));
  const big = shuffled.filter(i => !isSmall(words[i].core));
  return (style === 'easy' ? small.concat(big) : big.concat(small)).slice(0, k);
}
// The words to hide at the next level of unit u: round(N × step%) of the visible ones (at least 1)
export function nextBatch(u, words, step, style) {
  const total = u.to - u.from, hid = hiddenSet(u), candidates = [];
  for (let i = u.from; i < u.to; i++) if (!hid.has(i)) candidates.push(i);
  const k = Math.min(candidates.length, Math.max(1, Math.round(total * step / 100)));
  return pickWords(words, candidates, k, style);
}
// Scenes mode names (SPEC 5.7): "Scene 2", "Run-through 1–2"; shortLabel is for the running order
export const unitLabel = u => u.type === 'section' ? `Scene ${u.label}` : u.type === 'chain' ? `Run-through ${u.label}` : '';
export const shortLabel = u => u.type === 'section' ? `Scene ${u.label}` : u.type === 'chain' ? `Run ${u.label}` : '';
