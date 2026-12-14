import { test, eq, ok } from './harness.js';
import { tokenize } from '../js/text.js';
import { buildReport, suggestRating, finalStatus, TRICKY_MAX } from '../js/voice/report.js';

// Results from short letters, one per word: S said · H said after a long pause · W wrong · K skipped · - not read
// Words are 1 s apart, so the pace of n words read is about 60 words a minute.
function results(letters) {
  return Array.from(letters, (c, i) => (c === '-' ? { status: null }
    : { status: c === 'W' ? 'wrong' : c === 'K' ? 'skipped' : 'said', hesitated: c === 'H', t: i * 1000 }));
}
function report(script, letters, { covered = null, aid = {} } = {}) {
  const words = tokenize(script);
  return buildReport({ words, from: 0, to: words.length, results: results(letters),
    covered: covered && new Set(covered), aid: new Map(Object.entries(aid).map(([i, a]) => [+i, a])) });
}
const TEN = 'one two three four five six seven eight nine ten';

test('report: final status of a word', () => {
  eq(finalStatus({ status: 'said' }), 'said');
  eq(finalStatus({ status: 'said' }, 'cue'), 'cue');
  eq(finalStatus({ status: 'wrong' }, 'prompt'), 'prompted');
  eq(finalStatus({ status: null }, 'prompt'), 'prompted');
  eq(finalStatus({ status: 'skipped' }), 'skipped');
  eq(finalStatus({ status: null }), null);
  eq(finalStatus(undefined), null);
});

test('report: a clean reading', () => {
  const r = report(TEN, 'SSSSSSSSSS');
  eq(r.read, 10); eq(r.recalled, 10); eq(r.recall, 1); eq(r.notRead, 0); eq(r.prompts, 0); eq(r.missed, 0);
  eq(r.tricky, []);
  eq(r.wpm, 67);   // 10 words over 9 s
});

test('report: only covered words count', () => {
  // Words 1, 3 and 5 are covered: the wrong visible word 0 doesn't count
  const r = report(TEN, 'WSSKSSSSSS', { covered: [1, 3, 5] });
  eq(r.read, 3); eq(r.recalled, 2); eq(r.missed, 1);
  eq(r.status[0], undefined); eq(r.status[3], 'skipped');
  eq(r.tricky.map(x => x.word), ['four']);
});

test('report: a cue counts half, a prompt counts nothing', () => {
  const r = report(TEN, 'SSSSSSSSSS', { aid: { 2: 'cue', 4: 'prompt' } });
  eq(r.recalled, 8.5); eq(r.recall, .85); eq(r.prompts, 1);
  eq(r.status[2], 'cue'); eq(r.status[4], 'prompted');
});

test('report: words not reached are not part of the recall', () => {
  const r = report(TEN, 'SSSSS-----');
  eq(r.read, 5); eq(r.recall, 1); eq(r.notRead, 5);
});

test('report: nothing covered was read → no report', () => {
  eq(report(TEN, '----------'), null);
  eq(report(TEN, 'SSSSSSSSSS', { covered: [] }), null);
});

test('report: tricky words, missed first, then cues and pauses, each in reading order', () => {
  const r = report(TEN, 'SHSWSSSSKS', { aid: { 6: 'cue' } });
  eq(r.tricky.map(x => x.word), ['four', 'nine', 'two', 'seven']);
  eq(r.tricky.map(x => x.i), [3, 8, 1, 6]);
});

test('report: three missed words in a row show as one phrase', () => {
  const r = report(TEN, 'SSKKKKSSSS');
  eq(r.tricky.map(x => x.word), ['three four five…']);
  eq(r.tricky[0].i, 2);
  // Two in a row stay two words
  eq(report(TEN, 'SSKKSSSSSS').tricky.map(x => x.word), ['three', 'four']);
});

test('report: a skipped sentence counts its visible words too', () => {
  // Words 3 and 5 are covered; words 2 to 6 were skipped: one phrase from word 2
  const r = report(TEN, 'SSKKKKKSSS', { covered: [3, 5, 8] });
  eq(r.tricky.map(x => x.word), ['three four five…']);
  eq(r.tricky[0].i, 2);
  eq(r.missed, 2);
  // Skipped visible words alone are not tricky
  eq(report(TEN, 'SKKKSSSSSS', { covered: [8] }).tricky, []);
});

test('report: tricky words are listed once, at most ' + TRICKY_MAX, () => {
  const r = report('the cat and the dog and the bird and the fish', 'SWSSWSSWSSW');
  eq(r.tricky.map(x => x.word), ['cat', 'dog', 'bird', 'fish']);
  // Eight wrong words, never three in a row: only the first TRICKY_MAX show
  const many = report('ant x bee x cat x dog x eel x fox x gnu x hen x', 'WSWSWSWSWSWSWSWS');
  eq(many.tricky.map(x => x.word), ['ant', 'bee', 'cat', 'dog', 'eel'].slice(0, TRICKY_MAX));
});

test('report: no pace for a short reading', () => {
  eq(report('one two three four', 'SSSS').wpm, null);   // 3 s
});

test('rating with the mic (SPEC 6.7)', () => {
  const rep = recall => ({ recall });
  eq(suggestRating(rep(1), 0, 20), 'easy');
  eq(suggestRating(rep(.95), 0, 20), 'easy');
  eq(suggestRating(rep(1), 1, 20), 'good');      // any prompt: not Easy
  eq(suggestRating(rep(.9), 0, 20), 'good');
  eq(suggestRating(rep(.8), 0, 20), 'good');
  eq(suggestRating(rep(.79), 0, 20), 'hard');
  eq(suggestRating(rep(.95), 5, 20), 'hard');    // prompts on more than 20% of the covered words
  eq(suggestRating(rep(.95), 4, 20), 'good');    // exactly 20%
});

test('rating without the mic (SPEC 5.4)', () => {
  eq(suggestRating(null, 0, 20), 'good');
  eq(suggestRating(null, 4, 20), 'good');
  eq(suggestRating(null, 5, 20), 'hard');
  eq(suggestRating(null, 0, 0), 'good');
});

test('report and rating together: a rehearsal with 20 covered words', () => {
  // 18 said, one said after a cue, one prompted
  const script = Array.from({ length: 20 }, (_, i) => 'word' + i).join(' ');
  const r = report(script, 'S'.repeat(20), { aid: { 5: 'cue', 12: 'prompt' } });
  eq(r.recalled, 18.5); eq(r.read, 20);
  ok(Math.abs(r.recall - .925) < 1e-9);
  eq(suggestRating(r, 1, 20), 'good');
});
