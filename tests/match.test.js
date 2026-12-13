import { test, eq, ok } from './harness.js';
import { normalize, toTokens, same, exact, isNumberWord, similarity, scriptTokens } from '../js/voice/match.js';
import { tokenize, detectLang } from '../js/text.js';

test('match: normalize removes case, accents, apostrophes and hyphens', () => {
  eq(normalize("L'Été"), 'lete');
  eq(normalize('well-known'), 'wellknown');
  eq(normalize('Cœur'), 'coeur');
  eq(normalize('1,000'), '1000');
});

test('match: English contractions are expanded, French elisions are not', () => {
  eq(toTokens("don't", 'en-US'), ['do', 'not']);
  eq(toTokens('Cannot', 'en-US'), ['can', 'not']);
  eq(toTokens("It’s", 'en-US'), ['it', 'is']);                 // curly apostrophe
  eq(toTokens("its", 'en-US'), ['its']);                       // not a contraction
  eq(toTokens("qu'il", 'fr-FR'), ['quil']);
  eq(toTokens("don't", 'fr-FR'), ['dont']);                    // contractions are English only
});

test('match: short words must match exactly, long words can be slightly off', () => {
  ok(same('cat', 'cat'));
  ok(!same('cat', 'cut'), 'short words: no slack');
  ok(!same('cat', 'cats'), 'cat (3 letters) vs cats');
  ok(same('memorisation', 'memorization'), 'one letter off in a long word');
  ok(same('word', 'words'), '0.8 similarity');
  ok(!same('there', 'three') && !same('morning', 'evening'), 'too different');
  ok(similarity('abcd', 'abcd') === 1);
});

test('match: numbers in digits and in words', () => {
  ok(same('2024', '2024'));
  ok(!same('2024', '2025'), 'different digits never match, even if close');
  ok(isNumberWord('twenty') && isNumberWord('twentyfive') && isNumberWord('vingtetun') && isNumberWord('quatrevingtdix'));
  ok(!isNumberWord('tenet') && !isNumberWord('often') && !isNumberWord('and'));
  ok(exact('20', 'twenty'), 'heard digits, script in words');
  ok(exact('vingt', '20'), 'heard words, script in digits');
});

test('match: script number words are grouped into one token', () => {
  const toks = scriptTokens(tokenize('We sold one hundred and five cars, and two.'), 0, 9, 'en-US');
  eq(toks.map(t => t.norm), ['we', 'sold', 'onehundredandfive', 'cars', 'and', 'two']);
  eq([toks[2].w0, toks[2].w1], [2, 6]);
  // …but never across punctuation or a line break
  eq(scriptTokens(tokenize('One, two. Three\nfour'), 0, 4, 'en-US').map(t => t.norm), ['one', 'two', 'three', 'four']);
});

test('language detection: English, French, tie', () => {
  eq(detectLang(tokenize('The cat is on the table and it is happy.')), 'en-US');
  eq(detectLang(tokenize("Le chat est sur la table et l'enfant joue avec lui.")), 'fr-FR');
  eq(detectLang(tokenize('Paris Berlin Rome')), 'en-US');
});
