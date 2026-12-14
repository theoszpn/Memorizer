/* Performance (was the final recital): every word is covered and the user recites the whole script.
   - Without the mic: they press Space (or Next word) to check themselves word by word, in order.
   - With the mic (SPEC 6.8): words uncover as they're said. When the user is stuck, the coach
     gives the cue (first letter), then the word. Wrong or skipped words show as missed.
     At the end: time, words recalled and tricky words. */

import { WPM, XP, LANGS } from '../config.js';
import { fmtDur, fmtClock, fmtNum } from '../helpers.js';
import { save, data } from '../store.js';
import { ui, curText } from '../session.js';
import { scriptLang } from '../text.js';
import { addXP, markPracticed } from '../game.js';
import { $, app, esc, reducedMotion, toast, openModal } from './common.js';
import { sound } from './effects.js';
import { icon } from './icons.js';
import { renderHome } from './library.js';
import { renderWords, setWordState, renderPractice } from './rehearsal.js';
import { createCoach, speechSupported } from '../voice/coach.js';

// How a word got uncovered → its style
//   self: checked with Space, in order · out: tapped out of order · prompt: the word was given (with the mic on)
//   said / miss: the mic heard it right / the user got it wrong or skipped it
const HOW_CLASS = { self: 'rv', out: 'p', prompt: 'p', said: 'said', miss: 'miss' };
const MIC_ERRORS = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in your browser (the icon left of the address), then tap the mic button again.',
  'service-not-allowed': 'The microphone is blocked. Allow it for this site in your browser (the icon left of the address), then tap the mic button again.',
  'audio-capture': 'No microphone found. Plug one in, then tap the mic button again.',
  network: 'Voice needs an internet connection in this browser.',
};

export function renderRecital() {
  const t = curText(), N = ui.words.length;
  leaveRecital();
  ui.screen = 'recital';
  const lang = scriptLang(t, ui.words);
  ui.recital = {
    revealed: new Set(), how: new Map(), cursor: 0, start: null, timer: null, outOfOrder: 0, finished: false,
    lang, coach: null, aid: new Map(), micOn: false, voiceCursor: 0, curEl: null,
  };
  app.innerHTML = `<div class="screen recital">
    <div class="topbar">
      <button class="icon-btn" data-close aria-label="Back to rehearsal" title="Back to rehearsal">${icon('close')}</button>
      <p class="ptitle">${esc(t.title)}</p>
      <span class="tag timer" data-timer title="Time">0:00</span>
      <div class="pbar" role="progressbar" aria-label="Words recited" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    </div>
    <div class="r-head"><div><h1>Performance</h1>
      <p class="lvl-sub">Recite the whole script from memory. Target time about ${fmtDur(N / WPM * 60000)}.</p></div></div>
    <p class="intro">${speechSupported ? 'Turn on the mic and the words uncover as you say them, or press' : 'Press'}
      <kbd>Space</kbd> or tap <b>Next word</b> to check yourself word by word.</p>
    <p class="voice-status" data-vstatus role="status" aria-live="polite" hidden></p>
    <div class="textcard" id="txt"></div>
  </div>
  <div class="actionbar"><div class="inner">
    <button class="btn secondary" data-restart aria-label="Start the performance again" title="Start again">${icon('restart')}<span class="hide-sm">Restart</span></button>
    <button class="btn lg grow" data-nextword>Next word</button>
    ${speechSupported ? `<button class="icon-btn filled mic" data-mic aria-pressed="false" aria-label="Microphone" title="Microphone (M)">${icon('mic', 22)}</button>` : ''}
  </div></div>`;
  const txt = $('#txt');
  renderWords(txt, 0, N);
  ui.els.forEach(el => setWordState(el, true, false, false));
  moveCursor();
  $('[data-close]').onclick = () => { leaveRecital(); renderPractice(); };
  $('[data-restart]').onclick = () => renderRecital();
  $('[data-nextword]').onclick = recitalNext;
  if (speechSupported) $('[data-mic]').onclick = toggleMic;
  txt.addEventListener('click', e => { const w = e.target.closest('.w.h'); if (w) tapWord(+w.dataset.i); });
  txt.addEventListener('keydown', e => {
    const w = e.target.closest && e.target.closest('.w.h');
    if (w && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tapWord(+w.dataset.i); }
  });
  // The mic starts on if the user had it on last time (SPEC 6.8)
  const v = data.prefs.voice;
  if (speechSupported && v.enabled && v.noticeSeen) startMic(false);
}

// Leaving the recital (or starting it again): stop the timer and the mic
function leaveRecital() {
  const r = ui.recital;
  if (!r) return;
  stopRecitalTimer();
  if (r.coach) r.coach.stop('leave');
  r.finished = true;
}

/* ----------------------------- Words ----------------------------- */

// The follow-along cursor: with the mic on, the word the user should say next;
// otherwise, the next word to check with Space.
function setCur(i) {
  const r = ui.recital;
  if (r.curEl) r.curEl.classList.remove('cur');
  r.curEl = null;
  const el = ui.els[i];
  if (!el || r.finished) return;
  if (r.micOn && !data.prefs.voice.cursor) return;
  el.classList.add('cur'); r.curEl = el;
  el.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}
function moveCursor() {
  const r = ui.recital;
  while (r.cursor < ui.words.length && r.revealed.has(r.cursor)) r.cursor++;
  setCur(r.micOn ? r.voiceCursor : r.cursor);
}

// Uncover word i (or change its voice style: a word first missed can turn out said, and the reverse)
function reveal(i, how) {
  const r = ui.recital, el = ui.els[i];
  if (r.finished || !el) return;
  const was = r.how.get(i);
  if (was) {
    const voiceStyles = ['said', 'miss'];
    if (was !== how && voiceStyles.includes(was) && voiceStyles.includes(how)) {
      el.classList.remove(HOW_CLASS[was]); el.classList.add(HOW_CLASS[how]); r.how.set(i, how);
    }
    return;
  }
  startClock();
  r.revealed.add(i); r.how.set(i, how);
  el.classList.remove('h', 'cur', 'hint'); el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label');
  el.classList.add(HOW_CLASS[how]);
  if (!reducedMotion.matches) { el.classList.remove('popping'); void el.offsetWidth; el.classList.add('popping'); }
  if (how === 'self') sound('cue');
  else if (how === 'out' || how === 'prompt') sound('prompt');
  const pct = r.revealed.size / ui.words.length * 100;
  $('.pbar > i').style.width = pct + '%';
  $('.pbar').setAttribute('aria-valuenow', String(Math.round(pct)));
  moveCursor();
  if (r.revealed.size === ui.words.length) {
    // With the mic, wait a moment so the last word can be seen before the results
    if (r.coach) setTimeout(() => { if (ui.recital === r) finishRecital(); }, 1000); else finishRecital();
  }
}

// Space / Next word
export function recitalNext() {
  const r = ui.recital, N = ui.words.length;
  if (!r || r.finished) return;
  if (r.micOn) {
    // With the mic on, Next word gives the next covered word: it counts as a prompt
    let i = r.voiceCursor;
    while (i < N && r.revealed.has(i)) i++;
    if (i < N) givePrompt(i);
    else if (r.cursor < N) givePrompt(r.cursor);
  } else if (r.cursor < N) reveal(r.cursor, 'self');
}
function tapWord(i) {
  const r = ui.recital;
  if (r.finished || r.revealed.has(i)) return;
  if (r.micOn) return givePrompt(i);
  if (i !== r.cursor) r.outOfOrder++;
  reveal(i, i === r.cursor ? 'self' : 'out');
}
function giveCue(i) {
  const r = ui.recital;
  if (r.aid.has(i) || r.revealed.has(i)) return;
  r.aid.set(i, 'cue');
  setWordState(ui.els[i], true, false, true);
  sound('cue');
}
function givePrompt(i) {
  ui.recital.aid.set(i, 'prompt');
  reveal(i, 'prompt');
}

function startClock() {
  const r = ui.recital;
  if (r.start) return;
  r.start = Date.now();
  r.timer = setInterval(() => { const tm = $('[data-timer]'); if (tm) tm.textContent = fmtClock(Date.now() - r.start); }, 250);
}
function stopRecitalTimer() { if (ui.recital && ui.recital.timer) clearInterval(ui.recital.timer); }

/* ----------------------------- Voice ----------------------------- */

export function toggleMic() {
  const r = ui.recital;
  if (!r || r.finished || !speechSupported) return;
  if (r.micOn) { r.coach.stop('user'); data.prefs.voice.enabled = false; save(); return; }
  if (!data.prefs.voice.noticeSeen) return showVoiceNotice();
  startMic(true);
}

// First use: say what happens and where the audio goes (SPEC 6.13), before the browser asks for the mic
function showVoiceNotice() {
  openModal({
    html: `<div class="center"><div class="mark">${icon('mic', 26)}</div><h2>Recite with your voice</h2></div>
      <p>Turn on the mic and recite: the words you say uncover themselves. If you get stuck, you get the first letter, then the word.</p>
      <p class="muted">To turn your voice into text, your browser sends the audio to its speech service (Google in Chrome, Microsoft in Edge, Apple in Safari). Memorizer itself never records or keeps any audio.</p>
      <div class="acts"><button class="btn lg" data-ok data-autofocus>Turn on the mic</button><button class="btn plain" data-no>Not now</button></div>`,
    onMount(el, m) {
      $('[data-ok]', el).onclick = () => { m.close(); data.prefs.voice.noticeSeen = true; startMic(true); };
      $('[data-no]', el).onclick = () => m.close();
    },
  });
}

function startMic(byUser) {
  const r = ui.recital;
  if (byUser) { data.prefs.voice.enabled = true; save(); }
  if (!r.coach) {
    r.coach = createCoach({
      words: ui.words, from: 0, to: ui.words.length, lang: r.lang, stallMs: data.prefs.voice.stallMs,
      isCovered: i => !r.revealed.has(i),
      onWord: (i, status) => {
        if (ui.recital !== r || r.aid.get(i) === 'prompt') return;   // a given word keeps its style
        reveal(i, status === 'said' ? 'said' : 'miss');
      },
      onCursor: i => { if (ui.recital !== r) return; r.voiceCursor = i; if (r.micOn) setCur(i); },
      onStuck: (i, level) => {
        if (ui.recital !== r || r.finished) return;
        if (level === 1 && curText().settings.hints) giveCue(i); else givePrompt(i);
      },
      onState: (state, reason) => {
        if (ui.recital !== r) return;
        if (state === 'listening') r.autoStart = false;
        micState(state, reason);
      },
      onError: code => {
        if (ui.recital !== r) return;
        const refused = code === 'not-allowed' || code === 'service-not-allowed';
        if (refused) { data.prefs.voice.enabled = false; save(); }
        // Started on its own (not by a tap) and refused: some browsers want a tap first
        if (refused && r.autoStart) return toast('Tap the mic button to turn on the mic.', 4000);
        toast(MIC_ERRORS[code] || (code === 'language-not-supported'
          ? `This browser can't recognize ${LANGS[r.lang]}. Try Chrome or Edge.` : 'The microphone stopped.'), 6000);
      },
      onHeard: () => { if (ui.recital === r) startClock(); },
    });
  }
  r.autoStart = !byUser;
  r.coach.start(r.cursor);
}

function micState(state, reason) {
  const r = ui.recital, btn = $('[data-mic]'), line = $('[data-vstatus]');
  const on = state !== 'off';
  if (r.micOn !== on) { r.micOn = on; moveCursor(); }
  if (btn) { btn.setAttribute('aria-pressed', String(on)); btn.classList.toggle('on', on); }
  if (!line) return;
  line.hidden = false;
  line.classList.toggle('on', state === 'listening');
  // While listening, a small animated level meter sits before the text
  line.innerHTML = state === 'listening' ? `<span class="level" aria-hidden="true"><i></i><i></i><i></i></span>Listening (${LANGS[r.lang]})`
    : state === 'starting' ? 'Starting the mic…'
    : state === 'reconnecting' ? 'Reconnecting…'
    : reason === 'silence' ? 'Mic off after 2 minutes of silence'
    : reason === 'hidden' ? 'Mic off (you left the page)' : 'Mic off';
}

/* ----------------------------- End ----------------------------- */

async function finishRecital() {
  const r = ui.recital, t = curText();
  if (r.finished) return;
  r.finished = true; stopRecitalTimer();
  setCur(-1);
  const took = Date.now() - (r.start || Date.now()), target = ui.words.length / WPM * 60000, ratio = took / target;
  // With the mic: settle the results with the final alignment (SPEC 6.5)
  const results = r.coach ? await r.coach.finish() : null;
  if (ui.recital !== r) return;   // the user left meanwhile
  const voice = results && voiceReport(results, r);
  if (voice) showFinalStyles(voice.status);

  const verdict = ratio < .85 ? 'A bit faster than the target. Breathe and slow down on stage.'
    : ratio > 1.25 ? 'Slower than the target. A few more rehearsals will make it flow.' : 'Right on target.';
  addXP(XP.recital); markPracticed(); save();
  sound('curtain');
  openModal({
    html: `<div class="center"><div class="mark">${icon('check', 28)}</div><h2>Performance complete</h2>
        <p class="muted">${verdict}</p></div>
      <div class="group vreport">
        <div class="item"><span>Your time</span><b>${fmtDur(took)}</b></div>
        <div class="item"><span>Target time</span><b>about ${fmtDur(target)}</b></div>
        ${voice ? voiceRows(voice) : `<div class="item"><span>Checked out of order</span><b>${r.outOfOrder ? `${r.outOfOrder} word${r.outOfOrder === 1 ? '' : 's'}` : 'none'}</b></div>`}
        <div class="item"><span>Applause</span><b style="color:var(--accent-text)">+${XP.recital}</b></div>
      </div>
      ${voice ? trickyHTML(voice) : ''}
      <div class="acts"><button class="btn lg" data-again>Perform again</button><button class="btn secondary" data-home>Back to library</button></div>`,
    focusDialog: true,
    onMount(el, m) {
      $('[data-again]', el).onclick = () => { m.close(); renderRecital(); };
      $('[data-home]', el).onclick = () => { m.close(); renderHome(); };
    },
  });
}

// One status per word, from the final alignment and the help given:
// said · cue (said after a cue) · prompted · wrong · skipped · null (not read)
function finalStatus(res, aid) {
  if (aid === 'prompt') return 'prompted';
  const s = res && res.status;
  if (!s) return null;
  if (s === 'said') return aid === 'cue' ? 'cue' : 'said';
  return s;
}
function voiceReport(results, r) {
  const N = ui.words.length, status = [], weight = [], tricky = [], seen = new Set();
  let said = 0, cue = 0, read = 0;
  ui.words.forEach((w, i) => {
    const s = finalStatus(results[i], r.aid.get(i));
    status[i] = s;
    // 2 = missed (prompted, wrong, skipped) · 1 = said, but after a cue or a long pause
    weight[i] = s === 'prompted' || s === 'wrong' || s === 'skipped' ? 2 : s === 'cue' || (s && results[i].hesitated) ? 1 : 0;
    if (!s) return;
    read++;
    if (s === 'said') said++;
    if (s === 'cue') cue++;
  });
  if (!read) return null;
  // Tricky words: missed ones first, then the others, each group in reading order. Three or more
  // missed words in a row (a skipped sentence) show as one phrase: "On average we…"
  for (let i = 0; i < N;) {
    if (!weight[i]) { i++; continue; }
    let j = i + 1;
    while (j < N && weight[j] === weight[i]) j++;
    if (weight[i] === 2 && j - i >= 3) tricky.push({ i, weight: 2, word: ui.words.slice(i, i + 3).map(w => w.core).join(' ') + '…' });
    else for (let k = i; k < j; k++) tricky.push({ i: k, weight: weight[k], word: ui.words[k].core });
    i = j;
  }
  tricky.sort((a, b) => b.weight - a.weight || a.i - b.i);
  const chips = [];
  for (const x of tricky) {
    const key = x.word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); chips.push(x.word);
    if (chips.length === 5) break;
  }
  const recalled = said + cue / 2;
  return { status, read, recalled, recall: recalled / read, notRead: ui.words.length - read, tricky: chips };
}
// The voice part of the results: rows in the results list, then the tricky words as tags
function voiceRows(v) {
  return `<div class="item"><span>Words recalled</span><b>${fmtNum(v.recalled)} of ${v.read}</b></div>
    ${v.notRead ? `<div class="item"><span>Not heard</span><b>${v.notRead}</b></div>` : ''}`;
}
function trickyHTML(v) {
  return v.tricky.length ? `<p class="q">Tricky words</p><div class="tricky">${v.tricky.map(w => `<span class="tag red">${esc(w)}</span>`).join('')}</div>`
    : '<p class="tip">No tricky words.</p>';
}
// Make the script match the report: the final alignment can correct what was shown live
function showFinalStyles(status) {
  status.forEach((s, i) => {
    if (!s) return;
    const el = ui.els[i];
    el.classList.remove('h', 'hint', 'rv', 'p', 'said', 'miss');
    el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label');
    el.classList.add(s === 'said' || s === 'cue' ? 'said' : s === 'prompted' ? 'p' : 'miss');
  });
}
