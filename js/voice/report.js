/* The voice report and the suggested rating (SPEC 5.4, 6.7). (no DOM)

   buildReport() turns the final alignment of a reading (follower.js finalResults) into what the
   user sees: recall, tricky words and pace. suggestRating() picks Easy, Good or Hard.

   Tuning: change these after testing on real scripts. */

export const EASY_RECALL = 0.95;   // Easy: at least this recall and no prompts
export const HARD_RECALL = 0.8;    // Hard: recall below this…
export const HARD_PROMPTS = 0.2;   // …or prompts on more than this share of the covered words
export const TRICKY_MAX = 5;       // how many tricky words to show
const MIN_PACE_MS = 5000;          // a reading shorter than this has no pace

// One status per word, from the final alignment and the help given (aid: 'cue' | 'prompt'):
// said · cue (said after a cue) · prompted · wrong · skipped · null (not read)
export function finalStatus(res, aid) {
  if (aid === 'prompt') return 'prompted';
  const s = res && res.status;
  if (!s) return null;
  if (s === 'said') return aid === 'cue' ? 'cue' : 'said';
  return s;
}

/* words, from, to: the script words and the part that was read
   results: finalResults() for that part (indexed by word)
   covered: the words that were covered when the reading started (a Set, or null = every word)
   aid: a Map, word → 'cue' or 'prompt' (given by a tap or by the coach)
   Returns null if no covered word was read. Otherwise:
     status    the status of each covered word (array by word index; visible words have none)
     read      covered words read · recalled: said ones, a cue counting half · recall = recalled / read
     notRead   covered words never reached · prompts: covered words that were given
     missed    covered words said wrong or skipped
     tricky    up to TRICKY_MAX { i, word } to look at again, worst first
     wpm       words per minute over the whole reading (visible words included), or null */
export function buildReport({ words, from, to, results, covered = null, aid = new Map() }) {
  const isCovered = i => !covered || covered.has(i);
  const status = [], weight = [];
  let total = 0, read = 0, said = 0, cue = 0, prompts = 0, missed = 0;
  for (let i = from; i < to; i++) {
    if (!isCovered(i)) continue;
    total++;
    const s = finalStatus(results[i], aid.get(i));
    status[i] = s;
    // 2 = missed (prompted, wrong, skipped) · 1 = said, but after a cue or a long pause
    weight[i] = s === 'prompted' || s === 'wrong' || s === 'skipped' ? 2 : s === 'cue' || (s && results[i] && results[i].hesitated) ? 1 : 0;
    if (!s) continue;
    read++;
    if (s === 'said') said++;
    else if (s === 'cue') cue++;
    else if (s === 'prompted') prompts++;
    else missed++;
  }
  if (!read) return null;
  const recalled = said + cue / 2;
  return { status, read, recalled, recall: recalled / read, notRead: total - read, prompts, missed,
    tricky: trickyWords(words, from, to, weight, results), wpm: pace(results, from, to) };
}

// Tricky words: missed ones first, then the others, each group in reading order. Three or more
// missed words in a row (a skipped sentence, visible words included) show as one phrase from
// where the user lost the thread: "On average we…"
function trickyWords(words, from, to, weight, results) {
  const visibleMissed = i => weight[i] === undefined && results[i] && (results[i].status === 'skipped' || results[i].status === 'wrong');
  const missed = i => weight[i] === 2 || visibleMissed(i);
  const list = [];
  for (let i = from; i < to;) {
    if (missed(i)) {
      let j = i + 1;
      while (j < to && missed(j)) j++;
      const coveredMissed = [];
      for (let k = i; k < j; k++) if (weight[k] === 2) coveredMissed.push(k);
      if (coveredMissed.length && j - i >= 3) list.push({ i, weight: 2, word: words.slice(i, i + 3).map(w => w.core).join(' ') + '…' });
      else coveredMissed.forEach(k => list.push({ i: k, weight: 2, word: words[k].core }));
      i = j;
    } else {
      if (weight[i] === 1) list.push({ i, weight: 1, word: words[i].core });
      i++;
    }
  }
  list.sort((a, b) => b.weight - a.weight || a.i - b.i);
  const out = [], seen = new Set();
  for (const x of list) {
    const key = x.word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); out.push({ i: x.i, word: x.word });
    if (out.length === TRICKY_MAX) break;
  }
  return out;
}

// Words per minute: words read between the first and the last word heard
function pace(results, from, to) {
  let n = 0, t0 = Infinity, t1 = -Infinity;
  for (let i = from; i < to; i++) {
    const r = results[i];
    if (!r || !r.status) continue;
    n++;
    if (r.t !== undefined) { t0 = Math.min(t0, r.t); t1 = Math.max(t1, r.t); }
  }
  return n > 1 && t1 - t0 >= MIN_PACE_MS ? Math.round(n / ((t1 - t0) / 60000)) : null;
}

/* The rating to pre-select on rehearsal complete (SPEC 5.4, 6.7).
   report: buildReport() when the mic was used, or null · prompted: covered words that were given
   (tapped or by the coach) · covered: how many words were covered */
export function suggestRating(report, prompted, covered) {
  const manyPrompts = covered > 0 && prompted / covered > HARD_PROMPTS;
  if (!report) return manyPrompts ? 'hard' : 'good';
  if (report.recall < HARD_RECALL || manyPrompts) return 'hard';
  if (report.recall >= EASY_RECALL && prompted === 0) return 'easy';
  return 'good';
}
