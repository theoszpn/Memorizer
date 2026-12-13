import { test, eq } from './harness.js';
import { tokenize, countWords, computeSections } from '../js/text.js';

const cores = text => tokenize(text).map(w => w.core);
// n words "w0 w1 w2 …", used to build paragraphs of a given length
const words = (n, prefix = 'w') => Array.from({ length: n }, (_, i) => prefix + i).join(' ');

test('tokenize: punctuation stays outside the hidden part', () => {
  eq(tokenize('"Hello," she said.'), [
    { before: '', lead: '"', core: 'Hello', trail: ',"' },
    { before: ' ', lead: '', core: 'she', trail: '' },
    { before: ' ', lead: '', core: 'said', trail: '.' },
  ]);
});

test('tokenize: apostrophes and hyphens belong to the word', () => {
  eq(cores("don't well-known l'histoire"), ["don't", 'well-known', "l'histoire"]);
});

test('tokenize: line breaks are kept before the next word', () => {
  eq(tokenize('first\n\nsecond')[1].before, '\n\n');
});

test('tokenize: a lone dash sticks to the previous word on the same line', () => {
  const w = tokenize('wait — what');
  eq(w.map(x => x.core), ['wait', 'what']);
  eq(w[0].trail, ' —');
});

test('tokenize: accented words and numbers are words', () => {
  eq(cores('Élève à 2026, café.'), ['Élève', 'à', '2026', 'café']);
});

test('countWords ignores extra spaces and line breaks', () => {
  eq(countWords('one two  three\n four  '), 4);
  eq(countWords('   '), 0);
});

test('computeSections: one paragraph is one section', () => {
  eq(computeSections(tokenize(words(40))), [[0, 40]]);
});

test('computeSections: a short paragraph is merged with the next one', () => {
  const text = [words(30, 'a'), words(10, 'b'), words(30, 'c')].join('\n\n');
  eq(computeSections(tokenize(text)), [[0, 30], [30, 70]]);
});

test('computeSections: a short last paragraph is merged with the previous one', () => {
  const text = [words(30, 'a'), words(30, 'b'), words(5, 'c')].join('\n\n');
  eq(computeSections(tokenize(text)), [[0, 30], [30, 65]]);
});
