/* The follower: while the user reads aloud, keeps track of where they are in the script
   and what happened to each word. Then, at the end, a careful re-check of the whole
   reading (the "final alignment"). (no DOM) See SPEC.md 6.4 and 6.5.

   Words are handled as tokens (see match.js): `s` is the list of script tokens,
   `heard` the list of heard tokens, both in order.

   Tuning: change these after testing on real scripts. */
import { same, exact, isFiller, isNumberish, isNumberWord, isDigits, isWeak, scriptTokens, heardTokens } from './match.js';

export const WINDOW = 6;             // a heard word can match up to this many script words from the cursor
export const RESYNC_RUN = 3;         // unmatched words in a row before looking for them elsewhere in the script
export const HESITATION_MS = 2500;   // a longer pause before a word means "hesitated"…
export const HESITATION_FACTOR = 3;  // …or 3 × the usual pause of this reading, if that is longer
const MAX_ALIGN_CELLS = 300000;      // final alignment: above this size, keep the live results for that stretch

export class Follower {
  // words: tokenized script (text.js). Follows words [from, to), starting at word `startAt`.
  constructor({ words, from, to, lang, startAt = from }) {
    this.lang = lang;
    this.from = from; this.to = to;
    this.s = scriptTokens(words, from, to, lang);
    this.n = this.s.length;
    // firstTok[i - from] = the first token of word i (a quick lookup for long scripts)
    this.firstTok = new Array(to - from);
    for (let k = this.n - 1; k >= 0; k--) for (let i = this.s[k].w0; i < this.s[k].w1; i++) this.firstTok[i - from] = k;
    for (let i = to - from - 1, next = this.n; i >= 0; i--) { if (this.firstTok[i] === undefined) this.firstTok[i] = next; else next = this.firstTok[i]; }
    this.start = this.tokenAt(startAt);
    this.cursor = this.start;     // next expected script token
    this.res = [];                // per script token: 'said' | 'wrong' | 'skipped' | undefined
    this.time = [];               // per script token: when it was said
    this.exactly = [];            // per script token: said with no spelling slack
    this.repeats = [];            // per script token: times the user said it again (started over)
    this.ignored = [];            // [from, to) token ranges not followed (mic was off)
    this.heard = [];              // every heard token: { norm, t }
    this.matches = [];            // { h0, h1, s0, s1 }: heard tokens [h0,h1) matched script tokens [s0,s1)
    this.pending = [];            // heard tokens that matched nothing since the last match
    this.run = [];                // the current run of unmatched heard tokens (for re-sync)
    this.lastSaid = -1;           // last script token matched
    this.lastNum = false;         // the last match was a number (to absorb "hundred and five")
    this.hold = null;             // a heard token kept back until the next one tells us what it was
    this.changed = new Set();     // script tokens whose result changed since the last drain
  }

  // First script token at or after word i
  tokenAt(i) {
    if (i >= this.to) return this.n;
    return i <= this.from ? 0 : this.firstTok[i - this.from];
  }
  // The word the user is expected to say next (this.to when they reached the end)
  cursorWord() { return this.cursor < this.n ? this.s[this.cursor].w0 : this.to; }

  // A copy that can be fed interim words without touching this follower
  clone() {
    const c = Object.create(Follower.prototype);
    Object.assign(c, this);
    for (const k of ['res', 'time', 'exactly', 'repeats', 'ignored', 'heard', 'matches', 'pending', 'run']) c[k] = this[k].slice();
    c.hold = this.hold && { ...this.hold };
    c.changed = new Set();
    return c;
  }

  // Jump to word i without judging the words in between (e.g. the mic was off meanwhile)
  moveTo(i) {
    const k = this.tokenAt(i);
    if (k > this.cursor) this.ignored.push([this.cursor, k]);
    this.cursor = k; this.lastSaid = k - 1; this.pending = []; this.run = []; this.hold = null;
  }

  // Feed words from the recognizer: [{ text, t }]
  feedWords(list) { for (const tok of heardTokens(list, this.lang)) this.feed(tok); }
  feed(tok) {
    const h = this.heard.push(tok) - 1;
    this.process(h);
  }
  process(h) {
    if (this.hold) this.resolveHold(h);
    else this.step(h, true);
  }

  // One heard token. The order of the checks matters (SPEC 6.4).
  step(h, allowJoin) {
    const tok = this.heard[h].norm, c = this.cursor, s = this.s;
    if (c < this.n) {
      // 1. The expected word
      if (same(tok, s[c].norm)) return this.match(c, c + 1, h, h + 1);
      // 1b. One heard word for two script words ("everyone" for "every one")
      if (c + 1 < this.n && same(tok, s[c].norm + s[c + 1].norm)) return this.match(c, c + 2, h, h + 1);
      // 1c. The start of the expected word, said in pieces ("well" + "known" for "well-known"):
      //     wait for the next heard word before deciding
      if (allowJoin && s[c].norm.length > tok.length && s[c].norm.startsWith(tok)) {
        this.hold = { kind: 'join', h0: h, acc: tok };
        return;
      }
    }
    // 2. The rest of a number said in words, after its digits matched ("105" … "hundred and five")
    if (this.lastNum && isNumberish(tok)) {
      const m = this.matches[this.matches.length - 1];
      if (m && m.h1 === h) m.h1 = h + 1;
      return;
    }
    // 3. "um", "euh"…: ignore
    if (isFiller(tok)) return;
    // 4. The word just said, again, right after it: the user started over. Count a hesitation on it.
    if (this.lastSaid >= 0 && !this.pending.length && same(tok, s[this.lastSaid].norm)) {
      this.repeats[this.lastSaid] = (this.repeats[this.lastSaid] || 0) + 1;
      return;
    }
    // 5. A word further ahead: the words in between were not said
    for (let d = 1; d < WINDOW && c + d < this.n; d++) {
      if (!same(tok, s[c + d].norm)) continue;
      // Little words ("the", "de") are everywhere: only jump for one if the next heard word follows it
      if (isWeak(tok)) { this.hold = { kind: 'ahead', h0: h, d }; return; }
      return this.jumpTo(c + d, h);
    }
    // 6. No match: an extra word (a wrong word, a recognition error…)
    this.extra(h);
  }

  // A held token, and the token that came after it
  resolveHold(h) {
    const hold = this.hold, s = this.s, c = this.cursor, tok = this.heard[h].norm;
    this.hold = null;
    if (hold.kind === 'join') {
      const acc = hold.acc + tok;
      if (same(acc, s[c].norm)) return this.match(c, c + 1, hold.h0, h + 1);
      if (s[c].norm.length > acc.length && s[c].norm.startsWith(acc)) { this.hold = { ...hold, acc }; return; }
      // Not the pieces of the expected word after all: handle the held tokens one by one
      this.step(hold.h0, false);
      for (let k = hold.h0 + 1; k <= h; k++) this.process(k);
      return;
    }
    // 'ahead': keep the jump only if this token is the script word right after it
    const target = c + hold.d;
    if (target + 1 < this.n && same(tok, s[target + 1].norm)) {
      this.jumpTo(target, hold.h0);
      return this.step(h, true);
    }
    this.extra(hold.h0);
    this.process(h);
  }

  // Heard tokens [h0,h1) matched script tokens [s0,s1)
  match(s0, s1, h0, h1) {
    const t = this.heard[h0].t;
    const heardText = this.heard.slice(h0, h1).map(x => x.norm).join('');
    const scriptText = this.s.slice(s0, s1).map(x => x.norm).join('');
    let fresh = false;
    for (let k = s0; k < s1; k++) {
      // A word keeps its first result, except "skipped": saying it later (after going back) counts
      if (this.res[k] && this.res[k] !== 'skipped') continue;
      this.res[k] = 'said'; this.time[k] = t; this.exactly[k] = exact(heardText, scriptText);
      this.changed.add(k); fresh = true;
    }
    // fresh: this match gave a word its result (a re-read of words already said is not fresh)
    this.matches.push({ h0, h1, s0, s1, fresh });
    this.cursor = s1; this.lastSaid = s1 - 1;
    // Digits matched a number in words (or the reverse): the next number words heard are the rest of it
    this.lastNum = heardText !== scriptText && isDigits(heardText) !== isDigits(scriptText);
    this.pending = []; this.run = [];
  }

  // The user went on from script token `target`: the tokens in between were not said.
  // Extra words heard meanwhile are paired with them one-to-one ("wrong"), the rest are "skipped".
  jumpTo(target, h) {
    this.skipTo(target, h);
    this.match(target, target + 1, h, h + 1);
  }
  // The user went on from script token `target`, and heard token `h` is the first one there.
  // Judge the script tokens between the cursor and the target.
  skipTo(target, h) {
    // First look back: the heard words just before h may be the script words just before the
    // target. This happens when the user re-read a sentence, then went on from where they were.
    let stop = target;
    const used = new Set();
    while (stop - 1 >= this.cursor && h - (target - stop) - 1 >= 0) {
      const hk = h - (target - stop) - 1, k = stop - 1;
      if (this.res[k] || !same(this.heard[hk].norm, this.s[k].norm)) break;
      this.res[k] = 'said'; this.time[k] = this.heard[hk].t; this.exactly[k] = this.heard[hk].norm === this.s[k].norm;
      this.changed.add(k); used.add(hk); stop--;
    }
    // The rest were not said: extra words heard meanwhile are paired with them ("wrong"), then "skipped"
    const extras = this.pending.filter(p => !used.has(p) && p < h).length;
    for (let k = this.cursor, j = 0; k < stop; k++) if (!this.res[k]) this.mark(k, j++ < extras ? 'wrong' : 'skipped');
  }
  mark(k, result) {
    if (this.res[k]) return;
    this.res[k] = result; this.changed.add(k);
  }

  extra(h) {
    this.pending.push(h); this.run.push(h);
    if (this.run.length >= RESYNC_RUN) this.resync();
  }

  // Re-sync (SPEC 6.4 step 6): several heard words in a row matched nothing near the cursor.
  // Maybe the user went back to re-read, or jumped ahead. Look for the last few heard words
  // as a sequence anywhere in the script; move there only if it appears exactly once.
  resync() {
    const hs = this.run.slice(-RESYNC_RUN), r = hs.map(k => this.heard[k].norm), s = this.s;
    let found = -1;
    for (let p = this.start; p + RESYNC_RUN <= this.n; p++) {
      let ok = true;
      for (let i = 0; i < RESYNC_RUN && ok; i++) ok = same(r[i], s[p + i].norm);
      if (!ok) continue;
      if (found >= 0) return;   // appears twice: don't guess, wait for more words
      found = p;
    }
    if (found < 0) return;
    if (found >= this.cursor) {
      // Jumped ahead: the words in between were not said (looking back first, as in jumpTo)
      this.pending = [];   // a long jump: the words in between count as skipped, not wrong (SPEC 6.4)
      this.skipTo(found, hs[0]);
    }
    // (Jumped back to re-read: nothing is marked; words already said keep their result.)
    this.cursor = found;
    for (let i = 0; i < RESYNC_RUN; i++) this.match(found + i, found + i + 1, hs[i], hs[i] + 1);
  }

  // End of the reading: settle a token still held back
  flush() {
    const hold = this.hold;
    if (!hold) return;
    this.hold = null;
    if (hold.kind === 'ahead') return this.extra(hold.h0);
    this.step(hold.h0, false);
    for (let k = hold.h0 + 1; k < this.heard.length; k++) this.process(k);
    this.flush();
  }

  // Words whose live result changed since the last call
  drainChanges() {
    const words = new Set();
    for (const k of this.changed) for (let i = this.s[k].w0; i < this.s[k].w1; i++) words.add(i);
    this.changed.clear();
    return words;
  }

  // Live result of word i: { status, exact } or null
  wordResult(i) { return wordResultFrom(this, this.res, i); }
}

// Combine the results of the tokens of word i (a contraction has two tokens)
function wordResultFrom(f, res, i) {
  const rs = [];
  let exactly = true;
  for (let k = f.tokenAt(i); k < f.n && f.s[k].w0 <= i; k++) {
    if (!res[k]) continue;
    rs.push(res[k]);
    if (res[k] === 'said' && !f.exactly[k]) exactly = false;
  }
  if (!rs.length) return null;
  if (rs.every(r => r === 'said')) return { status: 'said', exact: exactly };
  if (rs.includes('said') || rs.includes('wrong')) return { status: 'wrong', exact: false };
  return { status: 'skipped', exact: false };
}

/* ------------------------------------------------------------------
   Final alignment (SPEC 6.5)
   The live follower decides word by word and can be fooled. At the end, line up the
   whole reading with the script properly, using a word-level edit distance:
   match = 0, substitution = 1 (wrong word), deletion = 1 (skipped), insertion = 1 (extra word).
   To stay fast on long scripts, the live follower's matches serve as fixed "anchors",
   and the edit distance only runs on the stretches between two anchors.
   ------------------------------------------------------------------ */

// Returns, for each word in [from, to): { status: 'said'|'wrong'|'skipped'|null, hesitated, t }
export function finalResults(f) {
  const res = [], time = [];
  const anchors = anchorChain(f.matches.filter(m => m.fresh));
  let prev = { h1: 0, s1: f.start };
  for (const a of anchors) {
    alignStretch(f, prev.h1, a.h0, prev.s1, a.s0, false, res, time);
    for (let k = a.s0; k < a.s1; k++) { res[k] = 'said'; time[k] = f.heard[a.h0].t; }
    prev = a;
  }
  // After the last anchor, script words the user never got to are "not read", not "skipped"
  alignStretch(f, prev.h1, f.heard.length, prev.s1, f.n, true, res, time);
  // Parts the follower didn't follow (mic off) get no result
  for (const [a, b] of f.ignored) for (let k = a; k < b; k++) res[k] = undefined;

  const out = [];
  for (let i = f.from; i < f.to; i++) {
    const r = wordResultFrom(f, res, i);
    let t, repeated = false;
    for (let k = f.tokenAt(i); k < f.n && f.s[k].w0 <= i; k++) {
      if (time[k] !== undefined && t === undefined) t = time[k];
      if (f.repeats[k]) repeated = true;
    }
    out[i] = { status: r ? r.status : null, hesitated: repeated && !!r, t };
  }
  markPauses(out, f.from, f.to);
  return out;
}

// The longest chain of live matches that moves forward in both the reading and the script.
// Going back to re-read, or a wrong guess by the live follower, falls out of the chain.
export function anchorChain(matches) {
  const k = matches.length, best = new Array(k), from = new Array(k);
  const LOOKBACK = 400;   // enough in practice, and keeps this fast for long scripts
  for (let i = 0; i < k; i++) {
    best[i] = 1; from[i] = -1;
    for (let j = Math.max(0, i - LOOKBACK); j < i; j++) {
      if (matches[j].s1 <= matches[i].s0 && matches[j].h1 <= matches[i].h0 && best[j] + 1 > best[i]) {
        best[i] = best[j] + 1; from[i] = j;
      }
    }
  }
  let end = -1;
  for (let i = 0; i < k; i++) if (end < 0 || best[i] > best[end]) end = i;
  const chain = [];
  for (let i = end; i >= 0; i = from[i]) chain.unshift(matches[i]);
  return chain;
}

// Line up heard tokens [h0,h1) with script tokens [s0,s1) and write the results into res/time.
// freeEnd: script tokens after the last one used are "not read" rather than "skipped".
function alignStretch(f, h0, h1, s0, s1, freeEnd, res, time) {
  const m = h1 - h0, n = s1 - s0;
  if (n <= 0) return;
  if (m === 0) { if (!freeEnd) for (let k = s0; k < s1; k++) res[k] = 'skipped'; return; }
  if (m * n > MAX_ALIGN_CELLS) { for (let k = s0; k < s1; k++) { res[k] = f.res[k]; time[k] = f.time[k]; } return; }

  const H = i => f.heard[h0 + i - 1].norm;   // 1-based helpers for the table below
  const S = j => f.s[s0 + j - 1].norm;
  const insCost = i => (isFiller(H(i)) ? 0 : 1);           // "um" costs nothing
  const W = n + 1, cost = new Float64Array((m + 1) * W), back = new Uint8Array((m + 1) * W);
  // back: 1 match, 2 substitution, 3 skipped (deletion), 4 extra (insertion), 5 two heard → one script, 6 one heard → two script
  for (let j = 1; j <= n; j++) { cost[j] = j; back[j] = 3; }
  for (let i = 1; i <= m; i++) {
    cost[i * W] = cost[(i - 1) * W] + insCost(i); back[i * W] = 4;
    for (let j = 1; j <= n; j++) {
      const hi = H(i), sj = S(j);
      let best, how;
      if (same(hi, sj)) { best = cost[(i - 1) * W + j - 1]; how = 1; }
      else { best = Infinity; }
      if (i >= 2 && cost[(i - 2) * W + j - 1] < best && same(H(i - 1) + hi, sj)) { best = cost[(i - 2) * W + j - 1]; how = 5; }
      if (j >= 2 && cost[(i - 1) * W + j - 2] < best && same(hi, S(j - 1) + sj)) { best = cost[(i - 1) * W + j - 2]; how = 6; }
      const sub = cost[(i - 1) * W + j - 1] + (isFiller(hi) ? 2 : 1);
      if (sub < best) { best = sub; how = 2; }
      const del = cost[i * W + j - 1] + 1;
      if (del < best) { best = del; how = 3; }
      const ins = cost[(i - 1) * W + j] + insCost(i);
      if (ins < best) { best = ins; how = 4; }
      cost[i * W + j] = best; back[i * W + j] = how;
    }
  }
  // Where the reading ends in the script. With freeEnd, the cheapest end, as early as possible.
  let jEnd = n;
  if (freeEnd) for (let j = 0; j <= n; j++) if (cost[m * W + j] < cost[m * W + jEnd] || (j < jEnd && cost[m * W + j] === cost[m * W + jEnd])) jEnd = j;

  let i = m, j = jEnd;
  while (i > 0 || j > 0) {
    const how = back[i * W + j], k = s0 + j - 1;
    if (how === 1 || how === 2) { res[k] = how === 1 ? 'said' : 'wrong'; if (how === 1) time[k] = f.heard[h0 + i - 1].t; i--; j--; }
    else if (how === 5) { res[k] = 'said'; time[k] = f.heard[h0 + i - 2].t; i -= 2; j--; }
    else if (how === 6) { res[k] = res[k - 1] = 'said'; time[k] = time[k - 1] = f.heard[h0 + i - 1].t; i--; j -= 2; }
    else if (how === 3) { res[k] = 'skipped'; j--; }
    else i--;
  }
}

// Long pauses (SPEC 6.4 "Timing"): a word said after a pause longer than
// max(HESITATION_MS, 3 × the median pause of this reading) is marked hesitated.
export function markPauses(results, from, to) {
  const pauses = [];
  let last;
  for (let i = from; i < to; i++) {
    const r = results[i];
    if (!r || r.status !== 'said' || r.t === undefined) continue;
    if (last !== undefined) { r.pause = r.t - last; pauses.push(r.pause); }
    last = r.t;
  }
  if (!pauses.length) return;
  const sorted = pauses.slice().sort((a, b) => a - b), median = sorted[Math.floor(sorted.length / 2)];
  const limit = Math.max(HESITATION_MS, HESITATION_FACTOR * median);
  for (let i = from; i < to; i++) if (results[i] && results[i].pause > limit) results[i].hesitated = true;
}
