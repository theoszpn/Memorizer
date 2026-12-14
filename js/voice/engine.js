/* Speech engine: turns the microphone into words, using the browser's Web Speech API.
   See SPEC.md 6.2.

   The rest of the app only uses `speechSupported`, start(), stop() and the callbacks, so another
   engine (for example one that runs fully offline) could replace this file later.

   Callbacks:
     onWords({ final, interim })  final: words that won't change any more; interim: the current
                                  guess for what is being said (replaced at each call).
                                  Each word is { text, t }, t = when it was first seen (ms).
     onState(state)               'starting' | 'listening' | 'reconnecting' | 'off'
     onError(code)                a problem that turned the mic off: 'not-allowed', 'audio-capture',
                                  'network', 'language-not-supported', 'local-unavailable'…

   Private mode (SPEC 6.2, 6.11): with local = true the browser recognizes speech on the device
   (`processLocally`), so the audio never leaves it and it works offline. The browser must first
   download a speech model per language: localStatus() says whether it's there, installLocal()
   downloads it (only allowed right after a tap or click). */

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = !!Recognition;
// On-device recognition: only in browsers that have SpeechRecognition.available()
export const localSupported = speechSupported && typeof Recognition.available === 'function';

// 'available' | 'downloadable' | 'downloading' | 'unavailable' for this language on this device
export async function localStatus(lang) {
  if (!localSupported) return 'unavailable';
  try { return await Recognition.available({ langs: [lang], processLocally: true }); } catch (e) { return 'unavailable'; }
}
// Download the speech model for this language. Resolves to true once it's installed.
export async function installLocal(lang) {
  if (!localSupported || typeof Recognition.install !== 'function') return false;
  try { return await Recognition.install({ langs: [lang], processLocally: true }); } catch (e) { return false; }
}

// After these errors, trying again is pointless: the mic turns off and the user is told why
const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported', 'local-unavailable']);
const QUICK_END_MS = 1500;   // a session shorter than this counts as a failed start…
const MAX_BACKOFF_MS = 5000; // …and we wait longer and longer (up to this) before trying again
const STOP_WAIT_MS = 2000;   // stop(): wait at most this long for the last words

export function createEngine({ lang, local = false, phrases = [], onWords = () => {}, onState = () => {}, onError = () => {} }) {
  let rec = null;             // the current recognition session
  let wanted = false;         // the user wants the mic on
  let state = 'off';
  let backoff = 0, startedAt = 0, restartTimer = null;
  let usePhrases = phrases.length > 0 && typeof window.SpeechRecognitionPhrase === 'function';
  // Per session: results already passed on as final, "first seen" times of the words after them,
  // and the last interim words (kept in case the session ends without finalizing them)
  let doneIdx = 0, times = [], interim = [];
  let endWaiters = [];

  const setState = s => { if (s !== state) { state = s; onState(s); } };
  const split = text => text.trim().split(/\s+/).filter(Boolean);

  function build() {
    const r = new Recognition();
    r.lang = lang;
    r.continuous = true;         // keep listening across sentences
    r.interimResults = true;     // give guesses while the user is still speaking
    r.maxAlternatives = 1;
    if (local) r.processLocally = true;   // Private mode: recognize on the device only
    // Optional: tell the recognizer which unusual words to expect (names, jargon). Not in every browser.
    if (usePhrases && 'phrases' in r) {
      try { r.phrases = phrases.map(p => new window.SpeechRecognitionPhrase(p, 2)); } catch (e) { usePhrases = false; }
    }
    r.onstart = () => { startedAt = Date.now(); setState('listening'); };
    r.onresult = onResult;
    r.onerror = e => onRecError(e.error);
    r.onend = onEnd;
    return r;
  }

  function onResult(e) {
    const now = Date.now(), finals = [], rest = [];
    // Results before doneIdx were already passed on; a result never changes once it is final
    let i = doneIdx;
    for (; i < e.results.length && e.results[i].isFinal; i++) finals.push(...split(e.results[i][0].transcript));
    doneIdx = i;
    for (; i < e.results.length; i++) rest.push(...split(e.results[i][0].transcript));
    // The API gives no time per word: use the moment each word position first appeared
    while (times.length < finals.length + rest.length) times.push(now);
    const final = finals.map((text, k) => ({ text, t: times[k] }));
    times = times.slice(finals.length, finals.length + rest.length);
    interim = rest.map((text, k) => ({ text, t: times[k] }));
    onWords({ final, interim });
  }

  function onRecError(code) {
    if (code === 'phrases-not-supported') { usePhrases = false; return; }   // the restart goes on without them
    // In Private mode this error means the language's speech model isn't on the device
    if (local && code === 'service-not-allowed') code = 'local-unavailable';
    if (!FATAL.has(code)) return;          // 'no-speech', 'aborted'…: onEnd restarts quietly
    wanted = false;
    onError(code);
  }

  function onEnd() {
    // Words still interim when a session ends will never be finalized: pass them on as final
    if (interim.length) { const words = interim; interim = []; onWords({ final: words, interim: [] }); }
    rec = null; doneIdx = 0; times = [];
    endWaiters.splice(0).forEach(f => f());
    if (!wanted) { setState('off'); return; }
    // The browser stopped listening (silence, time limit, network blip): start again.
    // If sessions keep ending right away, wait a bit longer each time.
    const quick = Date.now() - startedAt < QUICK_END_MS;
    backoff = quick ? Math.min(MAX_BACKOFF_MS, backoff ? backoff * 2 : 250) : 0;
    if (backoff) setState('reconnecting');
    restartTimer = setTimeout(begin, backoff);
  }

  function begin() {
    restartTimer = null;
    if (!wanted || rec) return;
    try { rec = build(); rec.start(); }
    catch (e) { rec = null; backoff = Math.min(MAX_BACKOFF_MS, (backoff || 250) * 2); setState('reconnecting'); restartTimer = setTimeout(begin, backoff); }
  }

  return {
    get state() { return state; },
    start() {
      if (wanted) return;
      wanted = true; backoff = 0;
      setState('starting');
      if (!rec) begin();
    },
    // Turn the mic off. Resolves once the last words have come in (or after STOP_WAIT_MS).
    stop() {
      wanted = false;
      clearTimeout(restartTimer); restartTimer = null;
      if (!rec) { setState('off'); return Promise.resolve(); }
      return new Promise(resolve => {
        // If the browser takes too long to finish, cut it short (unless the mic was turned on again meanwhile)
        const timer = setTimeout(() => {
          if (!wanted && rec) { rec.onend = null; rec.abort(); onEnd(); } else resolve();
        }, STOP_WAIT_MS);
        endWaiters.push(() => { clearTimeout(timer); resolve(); });
        try { rec.stop(); } catch (e) { /* already stopping */ }
      });
    },
  };
}
