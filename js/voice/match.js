import { STOP_WORDS } from '../config.js';

/* Word matching for voice practice: is a heard word "the same" as a script word? (no DOM)
   See SPEC.md 6.3.

   Both sides are first turned into "tokens": lowercase, no accents, no punctuation.
   A script word usually gives one token, but an English contraction gives two
   ("don't" → "do" + "not"), and a number written in words can merge several script
   words into one token ("one hundred and five" → "onehundredandfive").

   Tuning: change these after testing on real scripts. */
export const FUZZY_MIN = 0.75;   // similarity needed to accept a slightly mis-recognized word
export const FUZZY_MIN_LEN = 4;  // words shorter than this must match exactly

// English contractions, expanded on both sides so "don't" matches "do not" and the reverse
const CONTRACTIONS = {
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'can not', cannot: 'can not', "won't": 'will not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not',
  "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not',
  "wouldn't": 'would not', "shouldn't": 'should not', "couldn't": 'could not', "mustn't": 'must not',
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "he'll": 'he will', "she'll": 'she will', "we'll": 'we will', "they'll": 'they will', "it'll": 'it will',
  "i'd": 'i would', "you'd": 'you would', "he'd": 'he would', "she'd": 'she would', "we'd": 'we would', "they'd": 'they would',
  "it's": 'it is', "that's": 'that is', "there's": 'there is', "here's": 'here is', "what's": 'what is',
  "who's": 'who is', "where's": 'where is', "he's": 'he is', "she's": 'she is', "let's": 'let us',
};

// Numbers written as words (English and French). Lenient on purpose: we don't work out
// the value, we just accept heard digits where the script has a number in words.
const NUMBER_PARTS = new Set(('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen ' +
  'sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion ' +
  'un une deux trois quatre cinq sept huit neuf dix onze douze treize quatorze quinze seize vingt vingts trente quarante ' +
  'cinquante soixante cent cents mille millions milliard milliards').split(' '));
const NUMBER_JOINS = new Set(['and', 'et']);   // "one hundred and five", "vingt-et-un"

// Sounds people make while thinking. Ignored, unless the script itself has that word.
const FILLERS = new Set(['um', 'umm', 'uh', 'uhm', 'uhh', 'er', 'erm', 'hmm', 'hm', 'mm', 'mmm', 'ah', 'euh', 'heu', 'hum', 'bah', 'ben']);

const DIGITS = /^\d+$/;
// Little words ("the", "de", "à"…), normalized like everything else
const STOP = new Set([...STOP_WORDS].map(w => normalize(w)));

// "L'Été" → "lete", "well-known" → "wellknown", "3.5" → "35"
export function normalize(word) {
  return word.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/\p{M}/gu, '')      // remove accents
    .replace(/[^\p{L}\p{N}]/gu, '');              // remove apostrophes, hyphens, any other punctuation
}

// One written word → its tokens. `lang` is 'en-US' or 'fr-FR'.
export function toTokens(word, lang) {
  let w = word.toLowerCase().replace(/[’ʼ‘`]/g, "'");
  if (lang && lang.startsWith('en')) {
    const bare = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (CONTRACTIONS[bare]) return CONTRACTIONS[bare].split(' ');
  }
  const n = normalize(w);
  return n ? [n] : [];
}

const numberCache = new Map();
// Is this token a number written in words? ("twenty", "twentyfive", "quatrevingtdix", "vingtetun")
export function isNumberWord(tok) {
  if (numberCache.has(tok)) return numberCache.get(tok);
  // Try to cut the token into known number parts, e.g. "twentyfive" = "twenty" + "five".
  // ok[i] = the first i letters can be cut that way; joins like "et" must sit between two parts.
  const ok = [true];
  for (let i = 1; i <= tok.length; i++) {
    ok[i] = false;
    for (let j = Math.max(0, i - 9); j < i && !ok[i]; j++) {
      const part = tok.slice(j, i);
      if (!ok[j]) continue;
      if (NUMBER_PARTS.has(part)) ok[i] = true;
      else if (NUMBER_JOINS.has(part) && j > 0 && i < tok.length) ok[i] = true;
    }
  }
  const res = tok.length > 0 && ok[tok.length];
  numberCache.set(tok, res);
  return res;
}
export const isDigits = tok => DIGITS.test(tok);
export const isNumberish = tok => isDigits(tok) || isNumberWord(tok) || NUMBER_JOINS.has(tok);
export const isFiller = tok => FILLERS.has(tok);
// Little words are everywhere in a script, so the follower is more careful with them (follower.js)
export const isWeak = tok => tok.length <= 2 || STOP.has(tok);

// Edit distance between two strings: how many letters to add, remove or change
export function editDistance(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j), cur = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}
// 1 = identical, 0 = nothing in common
export const similarity = (a, b) => 1 - editDistance(a, b) / Math.max(a.length, b.length, 1);

// Same word, with no spelling slack. Digits count as the same as a number in words.
export function exact(heard, script) {
  if (heard === script) return true;
  if (!heard || !script) return false;
  const hd = isDigits(heard), sd = isDigits(script);
  if (hd && sd) return false;
  if (hd) return isNumberWord(script);
  if (sd) return isNumberWord(heard);
  return false;
}

// Same word, allowing a slightly mis-recognized long word ("memorise" for "memorize")
export function same(heard, script) {
  if (exact(heard, script)) return true;
  if (!heard || !script || isDigits(heard) || isDigits(script)) return false;
  if (heard.length < FUZZY_MIN_LEN || script.length < FUZZY_MIN_LEN) return false;
  const longest = Math.max(heard.length, script.length);
  if (Math.abs(heard.length - script.length) > longest * (1 - FUZZY_MIN)) return false;   // quick reject
  return similarity(heard, script) >= FUZZY_MIN;
}

// The script part being followed → tokens. Each token remembers the words it comes from:
// words [w0, w1). Numbers written in words are merged into one token, so heard digits
// ("105") can match "one hundred and five" in one go.
export function scriptTokens(words, from, to, lang) {
  const toks = [];
  for (let i = from; i < to; i++) {
    const parts = toTokens(words[i].core, lang), next = words[i + 1];
    // Punctuation or a line break after this word: a number in words can't continue past it
    const pause = !!(words[i].trail || !next || next.lead || /\n/.test(next.before));
    parts.forEach((norm, k) => toks.push({ norm, w0: i, w1: i + 1, pause: pause && k === parts.length - 1 }));
  }
  const out = [];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (!isNumberWord(t.norm)) { out.push(t); continue; }
    // Start of a number in words: take the following number words too ("and"/"et" only between two)
    let end = k + 1;
    while (end < toks.length && !toks[end - 1].pause && (isNumberWord(toks[end].norm) ||
      (NUMBER_JOINS.has(toks[end].norm) && end + 1 < toks.length && isNumberWord(toks[end + 1].norm)))) end++;
    const run = toks.slice(k, end);
    out.push({ norm: run.map(r => r.norm).join(''), w0: run[0].w0, w1: run[run.length - 1].w1, pause: run[run.length - 1].pause });
    k = end - 1;
  }
  return out;
}

// What the recognizer heard → tokens, each with the time it was first seen
export function heardTokens(heardWords, lang) {
  const out = [];
  for (const { text, t } of heardWords) {
    for (const part of String(text).split(/\s+/)) for (const norm of toTokens(part, lang)) out.push({ norm, t });
  }
  return out;
}
