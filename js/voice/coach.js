/* The coach: connects the speech engine and the follower to a screen. See SPEC.md 6.1, 6.6, 6.8.

   The screen creates one coach per reading and gives it callbacks:
     onWord(i, status, early)  word i was said ('said') or missed ('wrong' / 'skipped').
                               early = true: uncovered from an interim guess (exact match only)
     onCursor(i)               the user is expected to say word i next (i = to at the end)
     onStuck(i, level)         no word heard for a while on covered word i: 1 = give the cue,
                               2 = give the word (prompt)
     onState(state, reason)    mic state ('starting' | 'listening' | 'reconnecting' | 'off');
                               when off, why: 'user' | 'silence' | 'hidden' | 'error' | 'finish' | 'leave'
     onError(code)             the mic turned off because of a problem (engine.js lists the codes)
     onHeard()                 the first words were heard
     onActivity()              words are coming in (for the level meter)
     isCovered(i)              the screen says whether word i is still covered

   Tuning: change these after testing on real scripts. */
import { createEngine, speechSupported } from './engine.js';
import { Follower, finalResults } from './follower.js';

export { speechSupported };
export const SILENCE_OFF_MS = 120000;   // the mic turns off after 2 minutes without speech
const TICK_MS = 200;                    // how often the coach checks whether the user is stuck

export function createCoach({ words, from, to, lang, local = false, stallMs = 3000, isCovered = () => false,
  onWord = () => {}, onCursor = () => {}, onStuck = () => {}, onState = () => {}, onError = () => {}, onHeard = () => {},
  onActivity = () => {} }) {
  let follower = null, engine = null, ticker = null, offReason = null;
  let heardAny = false, lastActivity = 0;
  // Stuck detection: the cursor word, since when, and how much help was given on it
  let cursor = -1, cursorAt = 0, stage = 0, stageAt = 0;

  function onWords({ final, interim }) {
    if (!final.length && !interim.length) return;
    lastActivity = Date.now();
    if (!heardAny) { heardAny = true; onHeard(); }
    onActivity();
    // Final words change the real follower: these results count
    if (final.length) {
      follower.feedWords(final);
      for (const i of follower.drainChanges()) {
        const r = follower.wordResult(i);
        if (r) onWord(i, r.status, false);
      }
    }
    // Interim words go through a copy: they only move the cursor, and uncover a covered word early
    // when it is an exact match (SPEC 6.4 "Interim and final words")
    const preview = follower.clone();
    preview.feedWords(interim);
    for (const i of preview.drainChanges()) {
      const r = preview.wordResult(i);
      if (r && r.status === 'said' && r.exact && !follower.wordResult(i)) onWord(i, 'said', true);
    }
    setCursor(preview.cursorWord());
  }

  function setCursor(i) {
    if (i === cursor) return;
    cursor = i; cursorAt = Date.now(); stage = 0;
    onCursor(i);
  }

  // Runs every TICK_MS while the mic is on
  function tick() {
    if (!engine || engine.state !== 'listening') return;
    const now = Date.now();
    if (now - lastActivity > SILENCE_OFF_MS) { stop('silence'); return; }
    // Stuck: only once the user has started speaking, and only on a covered word
    const stall = typeof stallMs === 'function' ? stallMs() : stallMs;   // 0 = never help
    if (!heardAny || !stall || cursor >= to || !isCovered(cursor)) return;
    const quietFor = now - Math.max(lastActivity, stage ? stageAt : cursorAt);
    if (stage < 2 && quietFor >= stall) {
      stage++; stageAt = now;
      onStuck(cursor, stage);
    }
  }

  function onVisibility() { if (document.hidden) stop('hidden'); }

  function stop(reason = 'user') {
    offReason = reason;
    clearInterval(ticker); ticker = null;
    document.removeEventListener('visibilitychange', onVisibility);
    return engine ? engine.stop() : Promise.resolve();
  }

  return {
    get listening() { return !!engine && engine.state !== 'off'; },
    // Turn the mic on and follow from word `at` (words before it are not judged)
    start(at) {
      if (this.listening) return;
      if (!follower) follower = new Follower({ words, from, to, lang, startAt: at });
      else if (at > follower.cursorWord()) follower.moveTo(at);   // the user went on with the mic off
      offReason = null;
      lastActivity = Date.now(); cursor = -1;
      setCursor(follower.cursorWord());
      if (!engine) {
        engine = createEngine({
          lang, local, phrases: unusualWords(words, from, to), onWords,
          onState: s => onState(s, s === 'off' ? offReason : null),
          onError: code => { offReason = 'error'; stop('error'); onError(code); },
        });
      }
      engine.start();
      ticker = ticker || setInterval(tick, TICK_MS);
      document.addEventListener('visibilitychange', onVisibility);
    },
    stop,
    // End of the reading: turn the mic off, wait for the last words, and run the final alignment.
    // Resolves to the result of each word (follower.js finalResults), or null if nothing was heard.
    async finish() {
      await stop('finish');
      if (!follower || !follower.heard.length) return null;
      follower.flush();
      return finalResults(follower);
    },
  };
}

// Unusual words help the recognizer: names (a capital letter inside a sentence) and long words
export function unusualWords(words, from, to, max = 50) {
  const out = new Set();
  for (let i = from; i < to && out.size < max; i++) {
    const w = words[i], prev = words[i - 1];
    const sentenceStart = !prev || /[.!?:…]/.test(prev.trail) || /\n/.test(w.before);
    if ((w.core.length > 1 && /^\p{Lu}/u.test(w.core) && !sentenceStart) || w.core.length >= 10) out.add(w.core);
  }
  return [...out];
}
