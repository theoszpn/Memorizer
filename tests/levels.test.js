import { test, eq, ok } from './harness.js';
import { tokenize } from '../js/text.js';
import { buildProgress, nextBatch, pickWords, hiddenSet, textPct } from '../js/levels.js';

const words = (n, prefix = 'w') => Array.from({ length: n }, (_, i) => prefix + i).join(' ');
const unit = (from, to, batches = []) => ({ from, to, batches });

test('buildProgress without chunk mode: one unit for the whole text', () => {
  const w = tokenize(words(12));
  const p = buildProgress({ settings: { chunk: false } }, w);
  eq(p.units.map(u => [u.type, u.from, u.to]), [['full', 0, 12]]);
});

test('buildProgress in chunk mode: sections, then chains up to the whole text', () => {
  const w = tokenize([words(30, 'a'), words(30, 'b'), words(30, 'c')].join('\n\n'));
  const p = buildProgress({ settings: { chunk: true } }, w);
  eq(p.units.map(u => u.label), ['1', '2', '1–2', '3', '1–3']);
  eq(p.units.map(u => [u.from, u.to]), [[0, 30], [30, 60], [0, 60], [60, 90], [0, 90]]);
});

test('nextBatch hides round(N × step%) words that were still visible', () => {
  const w = tokenize(words(10));
  const u = unit(0, 10, [[0, 1]]);
  const batch = nextBatch(u, w, 20, 'random');
  eq(batch.length, 2);
  ok(batch.every(i => i >= 2 && i < 10), `picked an already hidden or out-of-range word: ${batch}`);
});

test('nextBatch hides at least one word', () => {
  eq(nextBatch(unit(0, 4), tokenize(words(4)), 5, 'random').length, 1);
});

test('nextBatch hides everything left when fewer words remain than the step', () => {
  const u = unit(0, 5, [[0, 1, 2, 3]]);
  eq(nextBatch(u, tokenize(words(5)), 50, 'random'), [4]);
});

test('nextBatch stays inside the unit (a section in chunk mode)', () => {
  const batch = nextBatch(unit(10, 20), tokenize(words(30)), 50, 'random');
  ok(batch.every(i => i >= 10 && i < 20), `out of the section: ${batch}`);
});

test('hiding styles: "easy" hides small words first, "hard" key words first', () => {
  const w = tokenize('the elephant a memory');
  eq(pickWords(w, [0, 1, 2, 3], 2, 'easy').sort(), [0, 2]);
  eq(pickWords(w, [0, 1, 2, 3], 2, 'hard').sort(), [1, 3]);
});

test('hiddenSet combines every level', () => {
  eq([...hiddenSet(unit(0, 9, [[1, 2], [5]]))].sort(), [1, 2, 5]);
});

test('textPct: share of words hidden, 1 when mastered', () => {
  eq(textPct({ progress: { mastered: false, units: [{ ...unit(0, 10, [[0, 1, 2, 3, 4]]), done: false }] } }), 0.5);
  eq(textPct({ progress: { mastered: true, units: [] } }), 1);
  eq(textPct({ progress: null }), 0);
});
