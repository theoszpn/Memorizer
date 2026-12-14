/* Voice on a screen (SPEC 6.6, 6.8, 6.11–6.13), shared by rehearsals and the performance:
   the mic button and the status line under the title, the first-use sheet, error messages,
   Private mode, and the pieces of the voice report.

   A screen creates one voice session per reading with createVoice(). The session wraps the coach
   (voice/coach.js) and keeps the mic button and the status line up to date; the screen decides
   what to do with each word heard (onWord, onCursor, onStuck). */

import { LANGS, WPM } from '../config.js';
import { fmtNum } from '../helpers.js';
import { save, data } from '../store.js';
import { ui } from '../session.js';
import { $, esc, toast, openModal, modalStack, reducedMotion } from './common.js';
import { icon } from './icons.js';
import { createCoach, speechSupported } from '../voice/coach.js';
import { localSupported, localStatus, installLocal } from '../voice/engine.js';

export { speechSupported, localSupported };

const BLOCKED = 'The microphone is blocked. Allow it for this site in your browser (the icon left of the address), then tap the mic button again.';
const MIC_ERRORS = {
  'not-allowed': BLOCKED,
  'service-not-allowed': BLOCKED,
  'audio-capture': 'No microphone found. Plug one in, then tap the mic button again.',
  network: 'Voice needs an internet connection in this browser.',
};
const HEARING_MS = 700;   // the level meter moves for this long after words come in

export const micButtonHTML = () => (speechSupported
  ? `<button class="icon-btn filled mic" data-mic aria-pressed="false" aria-label="Microphone" title="Microphone (M)">${icon('mic', 22)}</button>` : '');
export const statusLineHTML = () => '<p class="voice-status" data-vstatus role="status" aria-live="polite" hidden></p>';

/* words, from, to, lang: what is read · isCovered(i): word i is still covered
   startAt(): the word to follow from when the mic turns on
   onWord(i, status), onCursor(i), onStuck(i, level), onHeard(): see voice/coach.js
   onMic(on): the mic turned on or off */
export function createVoice({ words, from, to, lang, isCovered, startAt, onWord, onCursor, onStuck, onHeard = () => {}, onMic = () => {} }) {
  const prefs = data.prefs.voice;
  let coach = null, on = false, autoStarted = false, closed = false, hearingTimer = null, onDevice = false;
  const local = () => localSupported && prefs.privateMode;

  function setStatus(html, listening = false) {
    const line = $('[data-vstatus]');
    if (!line) return;
    line.hidden = false;
    line.classList.toggle('on', listening);
    line.innerHTML = html;
  }
  function micState(state, reason) {
    const isOn = state !== 'off';
    if (isOn !== on) { on = isOn; onMic(on); }
    const btn = $('[data-mic]');
    if (btn) { btn.setAttribute('aria-pressed', String(isOn)); btn.classList.toggle('on', isOn); }
    // While listening, a small level meter moves whenever words are coming in
    if (state === 'listening') setStatus(`<span class="level" aria-hidden="true"><i></i><i></i><i></i></span>Listening (${LANGS[lang]}${onDevice ? ', on this device' : ''})`, true);
    else setStatus(state === 'starting' ? 'Starting the mic…'
      : state === 'reconnecting' ? 'Reconnecting…'
      : reason === 'silence' ? 'Mic off after 2 minutes of silence'
      : reason === 'hidden' ? 'Mic off (you left the page)' : 'Mic off');
  }
  function hearing() {
    const line = $('[data-vstatus]');
    if (!line || reducedMotion.matches) return;
    line.classList.add('hearing');
    clearTimeout(hearingTimer);
    hearingTimer = setTimeout(() => line.classList.remove('hearing'), HEARING_MS);
  }
  function onError(code) {
    const refused = code === 'not-allowed' || code === 'service-not-allowed';
    if (refused) { prefs.enabled = false; save(); }
    // Started on its own (not by a tap) and refused: some browsers want a tap first
    if (refused && autoStarted) return toast('Tap the mic button to turn on the mic.', 4000);
    toast(MIC_ERRORS[code]
      || (code === 'language-not-supported' ? `This browser can't recognize ${LANGS[lang]}. Try Chrome or Edge.`
      : code === 'local-unavailable' ? `Private mode needs the ${LANGS[lang]} speech model on this device. Tap the mic button to download it, or turn Private mode off in the settings.`
      : 'The microphone stopped.'), 6000);
  }

  async function start(byUser) {
    if (closed || !speechSupported || (coach && coach.listening)) return;
    if (byUser) { prefs.enabled = true; save(); }
    if (!local() && navigator.onLine === false) { toast(MIC_ERRORS.network, 5000); return; }
    if (local() && !(await setupPrivateMode(lang, { byUser, setStatus }))) return;
    if (closed) return;
    if (!coach) {
      onDevice = local();
      coach = createCoach({
        words, from, to, lang, local: onDevice, stallMs: () => prefs.stallMs, isCovered,
        onWord: (i, status, early) => { if (!closed) onWord(i, status, early); },
        onCursor: i => { if (!closed) onCursor(i); },
        onStuck: (i, level) => { if (!closed && !modalStack.length) onStuck(i, level); },   // no help behind a window
        onHeard: () => { if (!closed) onHeard(); },
        onActivity: hearing,
        onState: (state, reason) => { if (closed) return; if (state === 'listening') autoStarted = false; micState(state, reason); },
        onError: code => { if (!closed) onError(code); },
      });
    }
    autoStarted = !byUser;
    coach.start(startAt());
  }

  return {
    get on() { return on; },
    get used() { return !!coach; },        // the mic was turned on during this reading
    // The mic button or the M key
    toggle() {
      if (closed || !speechSupported) return;
      if (on) { coach.stop('user'); prefs.enabled = false; save(); return; }
      if (!prefs.noticeSeen) return showVoiceNotice(() => start(true));
      start(true);
    },
    // When the screen opens: the mic starts on if the user had it on last time (SPEC 6.8)
    autoStart() { if (speechSupported && prefs.enabled && prefs.noticeSeen) start(false); },
    // End of the reading: mic off, final alignment. Resolves to the results, or null if nothing was heard.
    async finish() {
      if (!coach) return null;
      const results = await coach.finish();
      closed = true;
      return results;
    },
    // Leaving the screen or starting the reading again: mic off, results thrown away
    discard() {
      if (closed) return;
      if (on) micState('off', 'leave');   // the button shows off until a new reading turns it on
      closed = true;
      clearTimeout(hearingTimer);
      if (coach) coach.stop('leave');
    },
  };
}

// First use: say what happens and where the audio goes (SPEC 6.13), before the browser asks for the mic
function showVoiceNotice(onOk) {
  const priv = localSupported && data.prefs.voice.privateMode;
  openModal({
    html: `<div class="center"><div class="mark">${icon('mic', 26)}</div><h2>Rehearse with your voice</h2></div>
      <p>Turn on the mic and read aloud: the covered words you say uncover themselves. If you get stuck, you get the first letter, then the word.</p>
      <p class="muted">${priv ? 'Private mode is on: your browser recognizes your voice on this device, and the audio never leaves it.'
        : 'To turn your voice into text, your browser sends the audio to its speech service (Google in Chrome, Microsoft in Edge, Apple in Safari).'}
        Memorizer itself never records or keeps any audio.</p>
      <div class="acts"><button class="btn lg" data-ok data-autofocus>Turn on the mic</button><button class="btn plain" data-no>Not now</button></div>`,
    onMount(el, m) {
      $('[data-ok]', el).onclick = () => { m.close(); data.prefs.voice.noticeSeen = true; save(); onOk(); };
      $('[data-no]', el).onclick = () => m.close();
    },
  });
}

/* Private mode needs the language's speech model on the device. Checks, and downloads it when
   the user just tapped (browsers only allow the download right after a tap or click).
   fromSettings: the user is turning Private mode on in the settings sheet.
   Resolves to true when recognition can run on the device. */
export async function setupPrivateMode(lang, { byUser = false, fromSettings = false, setStatus = () => {} } = {}) {
  const st = await localStatus(lang);
  if (st === 'available') return true;
  if (st === 'unavailable') {
    toast(`Private mode can't recognize ${LANGS[lang]} in this browser.${fromSettings ? '' : ' Turn it off in the settings to use voice.'}`, 6000);
    return false;
  }
  if (!byUser) { toast('Tap the mic button to finish setting up Private mode.', 4000); return false; }
  setStatus(`Downloading the ${LANGS[lang]} speech model…`);
  toast(`Downloading the ${LANGS[lang]} speech model. This happens once.`, 4000);
  const ok = await installLocal(lang);
  if (!ok) toast(`The speech model couldn't be downloaded. Try again, or turn Private mode off in the settings.`, 6000);
  return ok;
}

/* ----------------------------- The voice report ----------------------------- */

// Rows for a results list (a .group): recall, words not heard, pace
export function reportRowsHTML(rep) {
  return `<div class="item"><span>Recall</span><b>${fmtNum(rep.recalled)} of ${rep.read} covered word${rep.read === 1 ? '' : 's'}</b></div>
    ${rep.notRead ? `<div class="item"><span>Not read</span><b>${rep.notRead} word${rep.notRead === 1 ? '' : 's'}</b></div>` : ''}
    ${rep.wpm ? `<div class="item"><span>Pace</span><b>${rep.wpm} words/min <span class="muted">(target ${WPM})</span></b></div>` : ''}`;
}
// The tricky words as tags; tapping one flashes it in the script
export function trickyHTML(rep) {
  return rep.tricky.length
    ? `<p class="q">Tricky words</p><div class="tricky">${rep.tricky.map(x =>
        `<button type="button" class="tag red" data-flash="${x.i}" title="Show it in the script">${esc(x.word)}</button>`).join('')}</div>`
    : '<p class="tip">No tricky words.</p>';
}
const PEEK_MS = 1800;
export function bindTricky(el) {
  el.querySelectorAll('[data-flash]').forEach(b => b.onclick = () => flashWord(+b.dataset.flash, el.parentElement));
}
// The sheet fades away for a moment while the word glows in the script, then comes back
function flashWord(i, overlay) {
  const w = ui.els[i];
  if (!w) return;
  w.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash');
  overlay.classList.add('peek');
  clearTimeout(overlay.peekTimer);
  overlay.peekTimer = setTimeout(() => { w.classList.remove('flash'); overlay.classList.remove('peek'); }, PEEK_MS);
}
// Make the script match the report: the final alignment can correct what was shown live
export function showFinalStyles(status) {
  status.forEach((s, i) => {
    if (!s) return;
    const el = ui.els[i];
    if (!el) return;
    el.classList.remove('h', 'hint', 'rv', 'p', 'said', 'miss', 'cur');
    el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label');
    el.classList.add(s === 'said' || s === 'cue' ? 'said' : s === 'prompted' ? 'p' : 'miss');
  });
}
