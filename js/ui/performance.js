/* Performance (was the final recital): every word is covered and the user recites the whole script.
   - Without the mic: they press Space (or Next word) to check themselves word by word, in order.
   - With the mic (SPEC 6.8): words uncover as they're said. When the user is stuck, the coach
     gives the cue (first letter), then the word. Wrong or skipped words show as missed.
     At the end: time, words recalled and tricky words. */

import { WPM, XP } from '../config.js';
import { fmtDur, fmtClock } from '../helpers.js';
import { save, data } from '../store.js';
import { ui, curText } from '../session.js';
import { scriptLang } from '../text.js';
import { addXP, markPracticed } from '../game.js';
import { $, app, esc, reducedMotion, openModal } from './common.js';
import { sound } from './effects.js';
import { icon } from './icons.js';
import { renderHome } from './library.js';
import { renderWords, setWordState, renderPractice } from './rehearsal.js';
import { buildReport } from '../voice/report.js';
import { createVoice, speechSupported, micButtonHTML, statusLineHTML, reportRowsHTML, trickyHTML, bindTricky, showFinalStyles } from './voice.js';

// How a word got uncovered → its style
//   self: checked with Space, in order · out: tapped out of order · prompt: the word was given (with the mic on)
//   said / miss: the mic heard it right / the user got it wrong or skipped it
const HOW_CLASS = { self: 'rv', out: 'p', prompt: 'p', said: 'said', miss: 'miss' };
export function renderRecital() {
  const t = curText(), N = ui.words.length;
  leaveRecital();
  ui.screen = 'recital';
  const r = ui.recital = {
    revealed: new Set(), how: new Map(), cursor: 0, start: null, timer: null, outOfOrder: 0, finished: false,
    aid: new Map(), voiceCursor: 0, curEl: null, voice: null,
  };
  // Voice (SPEC 6.8): words uncover as they're said; stuck → cue, then the word
  r.voice = createVoice({
    words: ui.words, from: 0, to: N, lang: scriptLang(t, ui.words),
    isCovered: i => !r.revealed.has(i), startAt: () => r.cursor,
    onWord: (i, status) => {
      if (r.aid.get(i) === 'prompt') return;   // a given word keeps its style
      reveal(i, status === 'said' ? 'said' : 'miss');
    },
    onCursor: i => { r.voiceCursor = i; if (r.voice.on) setCur(i); },
    onStuck: (i, level) => {
      if (r.finished) return;
      if (level === 1 && curText().settings.hints) giveCue(i); else givePrompt(i);
    },
    onHeard: startClock,
    onMic: moveCursor,
  });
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
    ${statusLineHTML()}
    <div class="textcard" id="txt"></div>
  </div>
  <div class="actionbar"><div class="inner">
    <button class="btn secondary" data-restart aria-label="Start the performance again" title="Start again">${icon('restart')}<span class="hide-sm">Restart</span></button>
    <button class="btn lg grow" data-nextword>Next word</button>
    ${micButtonHTML()}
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
  r.voice.autoStart();
}

// Leaving the recital (or starting it again): stop the timer and the mic
function leaveRecital() {
  const r = ui.recital;
  if (!r) return;
  stopRecitalTimer();
  r.voice.discard();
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
  if (r.voice.on && !data.prefs.voice.cursor) return;
  el.classList.add('cur'); r.curEl = el;
  el.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}
function moveCursor() {
  const r = ui.recital;
  while (r.cursor < ui.words.length && r.revealed.has(r.cursor)) r.cursor++;
  setCur(r.voice.on ? r.voiceCursor : r.cursor);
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
    if (r.voice.used) setTimeout(() => { if (ui.recital === r) finishRecital(); }, 1000); else finishRecital();
  }
}

// Space / Next word
export function recitalNext() {
  const r = ui.recital, N = ui.words.length;
  if (!r || r.finished) return;
  if (r.voice.on) {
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
  if (r.voice.on) return givePrompt(i);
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

// The mic button or the M key
export function toggleMic() {
  const r = ui.recital;
  if (r && !r.finished) r.voice.toggle();
}

/* ----------------------------- End ----------------------------- */

async function finishRecital() {
  const r = ui.recital, t = curText();
  if (r.finished) return;
  r.finished = true; stopRecitalTimer();
  setCur(-1);
  const took = Date.now() - (r.start || Date.now()), target = ui.words.length / WPM * 60000, ratio = took / target;
  // With the mic: settle the results with the final alignment (SPEC 6.5)
  const results = await r.voice.finish();
  if (ui.recital !== r) return;   // the user left meanwhile
  const voice = results && buildReport({ words: ui.words, from: 0, to: ui.words.length, results, aid: r.aid });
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
        ${voice ? reportRowsHTML(voice) : `<div class="item"><span>Checked out of order</span><b>${r.outOfOrder ? `${r.outOfOrder} word${r.outOfOrder === 1 ? '' : 's'}` : 'none'}</b></div>`}
        <div class="item"><span>Applause</span><b style="color:var(--accent-text)">+${XP.recital}</b></div>
      </div>
      ${voice ? trickyHTML(voice) : ''}
      <div class="acts"><button class="btn lg" data-again>Perform again</button><button class="btn secondary" data-home>Back to library</button></div>`,
    focusDialog: true,
    onMount(el, m) {
      bindTricky(el);
      $('[data-again]', el).onclick = () => { m.close(); renderRecital(); };
      $('[data-home]', el).onclick = () => { m.close(); renderHome(); };
    },
  });
}
