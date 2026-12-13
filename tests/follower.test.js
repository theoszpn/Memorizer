import { test, eq, ok } from './harness.js';
import { tokenize } from '../js/text.js';
import { Follower, finalResults, anchorChain } from '../js/voice/follower.js';

// Read `heard` (words separated by spaces) against `script`, one word every 400 ms.
// Returns the live and final result of every script word, as short letters:
//   S said · W wrong · K skipped · - not read
const LETTER = { said: 'S', wrong: 'W', skipped: 'K' };
function read(script, heard, { lang = 'en-US', gapAt = {} } = {}) {
  const words = tokenize(script);
  const f = new Follower({ words, from: 0, to: words.length, lang });
  let t = 0;
  heard.split(/\s+/).filter(Boolean).forEach((text, k) => {
    t += 400 + (gapAt[k] || 0);
    f.feedWords([{ text, t }]);
  });
  f.flush();
  const live = words.map((w, i) => { const r = f.wordResult(i); return r ? LETTER[r.status] : '-'; }).join('');
  const results = finalResults(f);
  const final = results.map(r => (r.status ? LETTER[r.status] : '-')).join('');
  return { live, final, results, f };
}
const both = (r, expected) => { eq(r.live, expected, 'live'); eq(r.final, expected, 'final'); };

const FOX = 'The quick brown fox jumps over the lazy dog.';

test('follower: a perfect reading', () => {
  both(read(FOX, 'the quick brown fox jumps over the lazy dog'), 'SSSSSSSSS');
});

test('follower: a skipped word', () => {
  both(read(FOX, 'the quick fox jumps over the lazy dog'), 'SSKSSSSSS');
});

test('follower: a skipped sentence (short and long)', () => {
  both(read('Red green blue. Cats dogs birds. Up down left.', 'red green blue up down left'), 'SSSKKKSSS');
  // Longer than the look-ahead window: found again by re-sync
  both(read('We start here today. Then this sentence is far too long to be seen ahead easily. And we finish strong now.',
    'we start here today and we finish strong now'), 'SSSS' + 'K'.repeat(12) + 'SSSSS');
});

test('follower: a skipped sentence, then a sentence that starts like the last word said', () => {
  // "sleep" ends the first sentence and appears again in the third: it must not count as a repeat
  const script = 'Think about sleep. On average we spend a third of our lives asleep and that time is not wasted at all. While we sleep the brain sorts memories.';
  both(read(script, 'think about sleep while we sleep the brain sorts memories'), 'SSS' + 'K'.repeat(18) + 'SSSSSSS');
});

test('follower: a wrong word', () => {
  both(read(FOX, 'the quick green fox jumps over the lazy dog'), 'SSWSSSSSS');
});

test('follower: filler words inserted', () => {
  both(read(FOX, 'the um quick uh brown fox euh jumps over the lazy dog'), 'SSSSSSSSS');
});

test('follower: a repeated word counts as a hesitation, not a mistake', () => {
  const r = read('The cat sat on the mat.', 'the cat cat sat on the mat');
  both(r, 'SSSSSS');
  ok(r.results[1].hesitated, 'cat was repeated');
  ok(!r.results[2].hesitated);
});

test('follower: going back to re-read the previous sentence', () => {
  const script = 'Sleep helps the brain sort memories. It keeps the useful ones. It lets go of the rest.';
  const r = read(script, 'sleep helps the brain sort memories it keeps the useful ones sleep helps the brain sort memories it lets go of the rest');
  both(r, 'S'.repeat(17));
});

test('follower: a wrong word, then going back to correct it', () => {
  // The first attempt counts: "brown" stays wrong
  both(read(FOX, 'the quick green fox the quick brown fox jumps over the lazy dog'), 'SSWSSSSSS');
});

test('follower: stopping early leaves the rest "not read"', () => {
  both(read(FOX, 'the quick brown'), 'SSS------');
  both(read(FOX, ''), '---------');
});

test('follower: numbers in digits and in words', () => {
  both(read('We sold one hundred and five cars in 2024.', 'we sold 105 cars in 2024'), 'SSSSSSSSS');
  both(read('We sold 105 cars.', 'we sold one hundred and five cars'), 'SSSS');
  both(read('Il y a vingt-et-un jours.', 'il y a 21 jours', { lang: 'fr-FR' }), 'SSSSS');
  both(read('We sold 105 cars.', 'we sold 150 cars'), 'SSWS');
  // A list of numbers: each one is its own word
  both(read('Count one, two, three, four.', 'count one two three four'), 'SSSSS');
  both(read('Count one, two, three, four.', 'count 1 2 3 4'), 'SSSSS');
});

test('follower: English contractions, both ways', () => {
  both(read("I don't think it's ready.", 'I do not think it is ready'), 'SSSSS');
  both(read('I do not think it is ready.', "I don't think it's ready"), 'SSSSSSS');
});

test('follower: accents', () => {
  both(read('Le café était déjà très célèbre.', 'le cafe etait deja tres celebre', { lang: 'fr-FR' }), 'SSSSSS');
});

test('follower: French elisions', () => {
  both(read("L'histoire d'un homme qu'il aimait.", "l'histoire d'un homme qu'il aimait", { lang: 'fr-FR' }), 'SSSSS');
  both(read("L'histoire commence ici.", 'l histoire commence ici', { lang: 'fr-FR' }), 'SSS');
});

test('follower: hyphenated and joined words', () => {
  both(read('It is a well-known fact.', 'it is a well known fact'), 'SSSSS');
  both(read('Thank every one here.', 'thank everyone here'), 'SSSS');
});

test('follower: a long word slightly mis-recognized', () => {
  both(read('Memorization requires repetition.', 'memorisation requires repetitions'), 'SSS');
});

test('follower: a phrase that appears twice (re-sync must not jump to the wrong one)', () => {
  const script = 'At the end of the day we win. Then we go home happy and tired. At the end of the day we lose.';
  // The user restarts the first sentence while the cursor is on "Then": nothing is skipped
  const r = read(script, 'at the end of the day we win at the end of the day we win then we go home happy and tired at the end of the day we lose');
  both(r, 'S'.repeat(23));
});

test('follower: a short word is not taken as a jump ahead on its own', () => {
  // "the" appears 2 words ahead, but the next heard word doesn't follow it: just an extra word
  both(read('We saw a cat in the garden.', 'we saw the a cat in the garden'), 'SSSSSSS');
});

test('follower: interim words go through a copy and never change the real follower', () => {
  const words = tokenize(FOX);
  const f = new Follower({ words, from: 0, to: words.length, lang: 'en-US' });
  f.feedWords([{ text: 'the quick', t: 1 }]);
  const preview = f.clone();
  preview.feedWords([{ text: 'brown fox', t: 2 }]);
  eq(preview.cursorWord(), 4);
  eq(f.cursorWord(), 2);
  eq(f.wordResult(2), null);
  eq([...preview.drainChanges()], [2, 3]);
  eq(preview.wordResult(3), { status: 'said', exact: true });
});

test('follower: a long pause before a word means hesitated', () => {
  const r = read(FOX, 'the quick brown fox jumps over the lazy dog', { gapAt: { 5: 3000 } });
  ok(r.results[5].hesitated, '"over" came after a 3.4 s pause');
  eq(r.results.filter(x => x.hesitated).length, 1);
});

test('follower: following part of a script only (scenes, or the mic turned on midway)', () => {
  const words = tokenize('Red green blue cats dogs birds.');
  const f = new Follower({ words, from: 1, to: 5, lang: 'en-US', startAt: 2 });
  f.feedWords([{ text: 'blue cats', t: 1 }]);
  const res = finalResults(f);
  eq([res[2].status, res[3].status, res[4].status], ['said', 'said', null]);
  eq(res[0], undefined);
});

test('final alignment: the anchor chain drops going back and wrong guesses', () => {
  const m = (h0, s0) => ({ h0, h1: h0 + 1, s0, s1: s0 + 1 });
  // read 0-3, went back to 1-2, then went on with 4-5
  eq(anchorChain([m(0, 0), m(1, 1), m(2, 2), m(3, 3), m(4, 1), m(5, 2), m(6, 4), m(7, 5)]).map(a => a.s0), [0, 1, 2, 3, 4, 5]);
  // one wrong guess far ahead (s0 = 40) is dropped
  eq(anchorChain([m(0, 0), m(1, 40), m(2, 1), m(3, 2)]).map(a => a.s0), [0, 1, 2]);
});
