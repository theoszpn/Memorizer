/* Rehearsal screen: rehearsals, cues and prompts, challenge mode, voice, rehearsal complete,
   settings sheet. */

import { STEP_MIN, STEP_MAX, STEP_DELTA, XP, STYLE_OPTS } from '../config.js';
import { clamp, fmtNum } from '../helpers.js';
import { save, data, getText } from '../store.js';
import { ui, curText, curUnit, persistSession } from '../session.js';
import { tokenize, scriptLang } from '../text.js';
import { level, hiddenCount, hiddenSet, ensureProgress, nextBatch, unitLabel, shortLabel } from '../levels.js';
import { addXP, markPracticed } from '../game.js';
import { $, app, esc, reducedMotion, toast, floatApplause, applyTheme, openModal, confirmModal, showShortcuts, modalStack } from './common.js';
import { sound } from './effects.js';
import { icon } from './icons.js';
import { sliderHTML, bindSlider, segHTML, bindSeg, toggleHTML } from './controls.js';
import { renderHome } from './library.js';
import { renderMastery } from './curtain.js';
import { renderRecital } from './performance.js';
import { buildReport, suggestRating } from '../voice/report.js';
import { createVoice, speechSupported, localSupported, setupPrivateMode, micButtonHTML, statusLineHTML,
  reportRowsHTML, trickyHTML, bindTricky, showFinalStyles } from './voice.js';

const END_DELAY_MS = 1000;   // with the mic: rehearsal complete opens this long after the last word

export function openPractice(id) {
  const t = getText(id);
  if (!t) return renderHome();
  ui.textId = id;
  ui.words = tokenize(t.content);
  ui.combo = 0;
  ensureProgress(t, ui.words);
  renderPractice();
}

// Render words [from, to) into a container. Each word core is split into
// first letter (.f) + rest (.r) so the cue (first letter) keeps the same width.
export function renderWords(container, from, to) {
  const frag = document.createDocumentFragment();
  ui.els = [];
  for (let i = from; i < to; i++) {
    const w = ui.words[i];
    const before = i === from ? w.before.replace(/^\s+/, '') : w.before;
    if (before) frag.appendChild(document.createTextNode(before));
    const tok = document.createElement('span');
    tok.className = 'tok';
    if (w.lead) tok.appendChild(document.createTextNode(w.lead));
    const el = document.createElement('span');
    el.className = 'w'; el.dataset.i = i;
    const chars = Array.from(w.core);
    const f = document.createElement('span'); f.className = 'f'; f.textContent = chars[0];
    const r = document.createElement('span'); r.className = 'r'; r.textContent = chars.slice(1).join('');
    el.append(f, r);
    tok.appendChild(el);
    if (w.trail) tok.appendChild(document.createTextNode(w.trail));
    frag.appendChild(tok);
    ui.els[i] = el;
  }
  container.replaceChildren(frag);
}
// hidden = covered, peeked = prompted (revealed), hinted = the cue (first letter) is showing,
// heard = what the mic made of it: 'said' or 'miss' (uncovered in that style), or nothing
export function setWordState(el, hidden, peeked, hinted, heard) {
  const h = hidden && !peeked && !heard;
  el.classList.toggle('h', h);
  el.classList.toggle('p', hidden && peeked);
  el.classList.toggle('said', hidden && !peeked && heard === 'said');
  el.classList.toggle('miss', hidden && !peeked && heard === 'miss');
  el.classList.toggle('hint', h && hinted);
  if (h) {
    el.tabIndex = 0; el.setAttribute('role', 'button');
    el.setAttribute('aria-label', hinted ? `Covered word starting with ${el.firstChild.textContent}, press to reveal` : 'Covered word, press for a cue');
  } else { el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label'); }
}
// Apply the unit's state to the word elements. Newly covered words grow in one after another.
function syncWords(u, fresh) {
  const hid = hiddenSet(u), pk = new Set(u.peeked), hn = new Set(u.hinted);
  const ripple = [];
  for (let i = u.from; i < u.to; i++) {
    const el = ui.els[i];
    if (fresh && fresh.has(i)) { ripple.push(el); continue; }
    setWordState(el, hid.has(i), pk.has(i), hn.has(i), heardAs(i));
  }
  const step = reducedMotion.matches ? 0 : Math.min(14, 700 / Math.max(1, ripple.length));
  ripple.forEach((el, j) => setTimeout(() => {
    setWordState(el, true, false, false);
    if (!reducedMotion.matches) { el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 400); }
  }, j * step));
}

// Running order (scenes mode): one segment per unit, done (check), current, or locked
function runningHTML(p) {
  return p.units.map((u, k) => {
    const unlocked = k === 0 || p.units[k - 1].done || u.done || k === p.current;
    const cls = [u.done ? 'done' : '', k === p.current ? 'cur' : '', unlocked ? '' : 'locked'].join(' ').trim();
    const mark = !unlocked ? icon('lock') : u.done ? icon('check') : '';
    return `<button class="${cls}" data-unit="${k}" ${unlocked ? '' : 'aria-disabled="true"'} ${k === p.current ? 'aria-current="step"' : ''}
      aria-label="${unitLabel(u)}${u.done ? ', done' : ''}${unlocked ? '' : ', locked'}">${mark}${shortLabel(u)}</button>`;
  }).join('');
}
const rehearsalName = n => (n ? `Rehearsal ${n}` : 'Read-through');

export function renderPractice() {
  const t = curText(), p = t.progress, u = curUnit();
  endReading();
  ui.screen = 'practice'; persistSession();
  app.innerHTML = `<div class="screen practice">
    <div class="topbar">
      <button class="icon-btn" data-close aria-label="Back to library" title="Back to library">${icon('close')}</button>
      <p class="ptitle">${esc(t.title)}</p>
      <button class="icon-btn" data-gear aria-label="Rehearsal settings" title="Settings">${icon('settings')}</button>
      <div class="pbar" role="progressbar" aria-label="Words covered" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    </div>
    <div class="r-head">
      <div aria-live="polite"><h1 class="lvl-badge"></h1><p class="lvl-sub"></p></div>
      <span class="tag hearts" title="Challenge mode: prompts left in this rehearsal"></span>
    </div>
    <div class="levelrow"><span class="tag warn" data-peeks></span><span class="tag green" data-combo></span></div>
    ${statusLineHTML()}
    ${p.units.length > 1 ? `<nav class="running" aria-label="Running order">${runningHTML(p)}</nav>` : ''}
    <div class="textcard" id="txt"></div>
    <p class="kbd-hint">Tap a covered word for a cue.<span class="keys"> <kbd>→</kbd> next, <kbd>←</kbd> previous, <kbd>H</kbd> cue${speechSupported ? ', <kbd>M</kbd> mic' : ''}.
      <button class="linkbtn" data-keys>All shortcuts</button></span></p>
  </div>
  <div class="actionbar"><div class="inner">
    <button class="btn secondary" data-prev aria-label="Previous rehearsal" title="Previous rehearsal">${icon('back')}<span class="hide-sm">Previous</span></button>
    <button class="btn lg grow" data-next>Next rehearsal</button>
    ${micButtonHTML()}
  </div></div>`;

  ui.dom = {
    bar: $('.pbar > i'), barWrap: $('.pbar'), hearts: $('.hearts'),
    badge: $('.lvl-badge'), sub: $('.lvl-sub'), peeks: $('[data-peeks]'),
    combo: $('[data-combo]'), prev: $('[data-prev]'), next: $('[data-next]'), txt: $('#txt'),
  };
  renderWords(ui.dom.txt, u.from, u.to);
  syncWords(u);
  updatePracticeUI(false);
  startReading();

  $('[data-close]').onclick = () => { endReading(); save(); renderHome(); };
  if (speechSupported) $('[data-mic]').onclick = toggleRehearsalMic;
  ui.dom.prev.onclick = onPrev;
  ui.dom.next.onclick = onNext;
  $('[data-gear]').onclick = openGear;
  $('[data-keys]').onclick = showShortcuts;
  ui.dom.txt.addEventListener('click', e => { const w = e.target.closest('.w.h'); if (w) tapWord(+w.dataset.i); });
  ui.dom.txt.addEventListener('keydown', e => {
    const w = e.target.closest && e.target.closest('.w.h');
    if (w && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); tapWord(+w.dataset.i); }
  });
  const run = $('.running');
  if (run) {
    run.addEventListener('click', e => {
      const b = e.target.closest('[data-unit]');
      if (!b || b.getAttribute('aria-disabled')) return;
      p.current = +b.dataset.unit; save(); renderPractice();
    });
    const cur = $('.cur', run);
    if (cur) run.scrollLeft = cur.offsetLeft - (run.clientWidth - cur.offsetWidth) / 2;
  }
}

function updatePracticeUI(animate = true) {
  const t = curText(), u = curUnit(), d = ui.dom;
  const total = u.to - u.from, hidden = hiddenCount(u), pct = total ? hidden / total * 100 : 0;
  const all = hidden >= total;
  d.bar.style.width = pct + '%';
  d.barWrap.setAttribute('aria-valuenow', String(Math.round(pct)));
  const name = all ? 'Final rehearsal' : rehearsalName(level(u));
  if (animate && d.badge.textContent && d.badge.textContent !== name) { d.badge.classList.remove('bump'); void d.badge.offsetWidth; d.badge.classList.add('bump'); }
  d.badge.textContent = name;
  d.sub.textContent = level(u) ? `${hidden} of ${total} words covered`
    : u.type === 'section' ? 'Read the whole scene out loud.' : u.type === 'chain' ? `Read scenes ${u.label} out loud.` : 'Read the whole script out loud.';
  d.peeks.hidden = !u.peeks;
  d.peeks.textContent = `${fmtNum(u.peeks)} prompt${u.peeks === 1 ? '' : 's'}`;
  d.combo.hidden = ui.combo < 2;
  d.combo.textContent = `Clean run ×${ui.combo}`;
  d.hearts.hidden = !t.settings.challenge;
  d.hearts.classList.toggle('red', u.hearts === 0);
  d.hearts.textContent = `${u.hearts} prompt${u.hearts === 1 ? '' : 's'} left`;
  d.prev.disabled = level(u) === 0;
  d.next.textContent = all ? 'Finish final rehearsal' : 'Next rehearsal';
}

// Tap on a covered word: the cue (first letter, if cues are on), then the prompt (the whole word)
function tapWord(i) {
  const t = curText(), u = curUnit();
  if (!stillCovered(i)) return;
  if (t.settings.hints && !u.hinted.includes(i)) giveCue(i); else givePrompt(i);
}
// A cue counts half a prompt; the prompt counts the other half (or a whole one without a cue).
// In challenge mode the prompt uses one of the 3 prompts. The coach gives them the same way.
function giveCue(i) {
  const u = curUnit();
  u.hinted.push(i); u.peeks += .5; sound('cue');
  showWord(i);
}
function givePrompt(i) {
  const u = curUnit();
  u.peeks += u.hinted.includes(i) ? .5 : 1;
  u.peeked.push(i); sound('prompt');
  loseHeart(u);
  showWord(i);
}
// Show word i in its current state, with a short fade when it changes
function showWord(i) {
  const u = curUnit(), el = ui.els[i];
  setWordState(el, hiddenSet(u).has(i), u.peeked.includes(i), u.hinted.includes(i), heardAs(i));
  if (!reducedMotion.matches) { el.classList.remove('popping'); void el.offsetWidth; el.classList.add('popping'); }
  save(); updatePracticeUI();
}
// Still covered: not prompted, and not uncovered by the mic
function stillCovered(i) {
  const u = curUnit();
  return hiddenSet(u).has(i) && !u.peeked.includes(i) && !heardAs(i);
}
export function hintNext() {
  const u = curUnit(), hid = hiddenSet(u);
  for (let i = u.from; i < u.to; i++) {
    if (hid.has(i) && stillCovered(i) && !u.hinted.includes(i)) {
      giveCue(i);
      ui.els[i].scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      return;
    }
  }
  toast('No covered word left for a cue');
}
function loseHeart(u) {
  if (!curText().settings.challenge) return;
  if (u.hearts > 0) u.hearts--;
  sound('out');
  const h = ui.dom.hearts; h.classList.remove('shake'); void h.offsetWidth; h.classList.add('shake');
  if (u.hearts === 0) setTimeout(outOfHearts, 350);
}
let outOfHeartsOpen = false;   // one "Out of prompts" window at a time
function outOfHearts() {
  if (outOfHeartsOpen || ui.screen !== 'practice') return;
  outOfHeartsOpen = true;
  const closed = () => { outOfHeartsOpen = false; };
  openModal({
    html: `<div class="center"><div class="mark warn">${icon('restart', 26)}</div><h2>Out of prompts</h2>
        <p class="muted">No worries, it's only a rehearsal. What do you want to do?</p></div>
      <div class="acts">
        <button class="btn" data-repeat data-autofocus>Repeat this rehearsal</button>
        <button class="btn secondary" data-back ${level(curUnit()) ? '' : 'disabled'}>Go back one rehearsal</button>
        <button class="btn plain" data-keep>Keep going</button>
      </div>`,
    onDismiss: closed,
    onMount(el, m) {
      $('[data-repeat]', el).onclick = () => { m.close(); closed(); repeatLevel(); };
      $('[data-back]', el).onclick = () => { m.close(); closed(); onPrev(); };
      $('[data-keep]', el).onclick = () => { m.close(); closed(); };
    },
  });
}
function resetRound(u) { u.peeked = []; u.hinted = []; u.peeks = 0; u.hearts = 3; }
function repeatLevel() {
  const u = curUnit();
  endReading(); resetRound(u); syncWords(u); save(); updatePracticeUI(); startReading();
  toast('Same words, one more time');
}

export function onPrev() {
  const u = curUnit();
  if (!level(u)) return;
  endReading(); u.batches.pop(); resetRound(u); syncWords(u); save(); updatePracticeUI(); startReading();
}
// Next rehearsal (or the end of the reading with the mic on)
let finishing = false;
export async function onNext() {
  const u = curUnit();
  if (finishing) return;
  if (level(u) === 0) { endReading(); return finishRound('good', true); }   // the read-through: no rating needed
  finishing = true;
  const report = await finishReading();
  finishing = false;
  if (ui.screen !== 'practice' || curUnit() !== u) return;   // the user left meanwhile
  if (hiddenCount(u) >= u.to - u.from) return report ? showFinalReview(report) : completeUnit();
  showLevelComplete(report);
}
// Words said wrong or skipped spoil a clean run too (only known with the mic)
const isClean = (u, report) => u.peeks === 0 && !(report && report.missed);
// Called once the user finishes a rehearsal. quiet: no sheet showed the applause, so show a small note.
function finishRound(rating, quiet = false, report = null) {
  const t = curText(), p = t.progress, u = curUnit();
  const clean = level(u) > 0 && isClean(u, report);
  const gained = XP.level + (clean ? XP.noPeek : 0);
  addXP(gained); p.levelsDone++; p.totalPeeks += u.peeks;
  if (level(u) > 0) ui.combo = clean ? ui.combo + 1 : 0;
  markPracticed();
  if (rating === 'easy' || rating === 'hard') {
    const before = t.settings.step;
    t.settings.step = clamp(before + (rating === 'easy' ? STEP_DELTA : -STEP_DELTA), STEP_MIN, STEP_MAX);
    if (t.settings.step !== before) toast(`Now covering ${t.settings.step}% of the words per rehearsal`);
  }
  if (quiet) floatApplause(gained);
  if (rating === 'repeat') { repeatLevel(); save(); return; }
  advanceLevel(u);
}
function advanceLevel(u) {
  const t = curText();
  const chosen = nextBatch(u, ui.words, t.settings.step, t.settings.style);
  u.batches.push(chosen);
  resetRound(u);
  endReading();
  syncWords(u, new Set(chosen));
  save(); updatePracticeUI();
  startReading();
}
function showLevelComplete(report) {
  const t = curText(), u = curUnit();
  const hidden = hiddenCount(u), clean = isClean(u, report);
  const xp = XP.level + (clean ? XP.noPeek : 0);
  // The rating to pre-select: from the voice report, or from the prompts (SPEC 5.4, 6.7)
  const suggested = suggestRating(report, u.peeked.length, hidden);
  const tip = report ? '' : clean ? 'No prompts at all. Feeling confident? Pick Easy to cover more words next time.'
    : suggested === 'hard' ? 'Quite a few prompts this time.' : 'Solid rehearsal. Keep the rhythm going.';
  const rateBtn = (r, label, sub) => `<button class="rate-btn ${r === suggested ? 'suggested' : ''}" data-r="${r}" ${r === suggested ? 'data-autofocus' : ''}>
    ${r === suggested ? '<span class="sugg">Suggested</span>' : ''}<b>${label}</b><small>${sub}</small></button>`;
  sound('done');
  openModal({
    html: `<div class="center"><div class="mark">${icon('check', 28)}</div><h2>${rehearsalName(level(u))} done</h2>
        <p class="muted">${clean ? 'Clean run' : u.peeks ? `${fmtNum(u.peeks)} prompt${u.peeks === 1 ? '' : 's'}` : 'No prompts'}, <b style="color:var(--accent-text)">+${xp} applause</b></p></div>
      ${report ? `<div class="group vreport">${reportRowsHTML(report)}</div>${trickyHTML(report)}` : ''}
      ${t.settings.adaptive ? `<p class="q">How did it go?</p>
        <div class="rate">${rateBtn('easy', 'Easy', `+${STEP_DELTA}% words`)}${rateBtn('good', 'Good', 'same pace')}${rateBtn('hard', 'Hard', `−${STEP_DELTA}% words`)}</div>`
        : `<div class="acts"><button class="btn lg" data-r="good" data-autofocus>Continue</button></div>`}
      ${tip ? `<p class="tip">${tip}</p>` : ''}
      <div class="acts"><button class="btn plain" data-r="repeat">Repeat this rehearsal</button></div>`,
    onDismiss: readAgain,
    onMount(el, m) {
      bindTricky(el);
      el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { m.close(); finishRound(b.dataset.r, false, report); });
    },
  });
}
// The final rehearsal of a scene (or of the script) read with the mic: show the report before moving on
function showFinalReview(report) {
  const u = curUnit();
  const hard = suggestRating(report, u.peeked.length, hiddenCount(u)) === 'hard';
  sound('done');
  openModal({
    html: `<div class="center"><div class="mark">${icon('check', 28)}</div><h2>Final rehearsal done</h2></div>
      <div class="group vreport">${reportRowsHTML(report)}</div>${trickyHTML(report)}
      ${hard ? '<p class="tip">Quite a few words were missed. You may want to repeat this rehearsal first.</p>' : ''}
      <div class="acts">
        <button class="btn lg" data-c ${hard ? '' : 'data-autofocus'}>Continue</button>
        <button class="btn secondary" data-repeat ${hard ? 'data-autofocus' : ''}>Repeat this rehearsal</button>
      </div>`,
    onDismiss: readAgain,
    onMount(el, m) {
      bindTricky(el);
      $('[data-c]', el).onclick = () => { m.close(); completeUnit(report); };
      $('[data-repeat]', el).onclick = () => { m.close(); repeatLevel(); };
    },
  });
}
function completeUnit(report = null) {
  const t = curText(), p = t.progress, u = curUnit();
  endReading();
  const clean = isClean(u, report);
  let gained = XP.level + (clean ? XP.noPeek : 0);
  p.levelsDone++; p.totalPeeks += u.peeks; u.done = true;
  markPracticed();
  if (p.current === p.units.length - 1) {
    gained += XP.master;
    addXP(gained);
    p.mastered = true; p.masteredCount++;
    save(); renderMastery(gained);
    return;
  }
  addXP(gained); save();
  sound('done');
  const next = p.units[p.current + 1];
  openModal({
    html: `<div class="center"><div class="mark">${icon('check', 28)}</div>
        <h2>${u.type === 'chain' ? `Run-through ${u.label} done` : `Scene ${u.label} learned`}</h2>
        <p class="muted"><b style="color:var(--accent-text)">+${gained} applause</b>. Next up: <b>${unitLabel(next)}</b></p></div>
      <div class="acts"><button class="btn lg" data-c data-autofocus>Continue</button></div>`,
    onDismiss: () => { p.current++; save(); renderPractice(); },
    onMount(el, m) { $('[data-c]', el).onclick = () => { m.close(); p.current++; save(); renderPractice(); }; },
  });
}
function openGear() {
  const t = curText(), s = t.settings, p = t.progress, u = curUnit();
  const scene = p.units.length > 1;
  openModal({
    html: `<h2>Rehearsal settings</h2>
      <div class="sec">${sliderHTML(s.step)}</div>
      <div class="sec"><span class="lbl">Which words to cover</span>${segHTML('style', STYLE_OPTS, s.style)}</div>
      <div class="sec"><div class="group">
        <div class="item">${toggleHTML('g-hints', 'Cues', 'First tap shows the first letter, second tap the word', s.hints)}</div>
        <div class="item">${toggleHTML('g-adapt', 'Adaptive pace', 'Rate each rehearsal to cover more or fewer words', s.adaptive)}</div>
        <div class="item">${toggleHTML('g-chal', 'Challenge mode', '3 prompts per rehearsal. Cues are free', s.challenge)}</div>
        <div class="item">${toggleHTML('g-sound', 'Sounds', '', data.prefs.sound)}</div>
      </div></div>
      <div class="sec">${voiceSettingsHTML()}</div>
      <div class="sec"><span class="lbl">Theme</span>${segHTML('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], data.prefs.theme)}</div>
      <div class="acts">
        <button class="btn secondary" data-recital>${icon('performance')}Give the performance</button>
        <button class="btn secondary" data-restart>${icon('restart')}Start ${scene ? 'this scene ' : ''}over</button>
        <button class="btn plain" data-keys>${icon('keyboard')}Keyboard shortcuts</button>
        <button class="btn" data-done data-autofocus>Done</button>
      </div>`,
    onDismiss: () => updatePracticeUI(),
    onMount(el, m) {
      bindSlider(el, () => u.to - u.from, v => { s.step = v; save(); });
      bindSeg(el, 'style', v => { s.style = v; save(); });
      bindSeg(el, 'theme', v => { data.prefs.theme = v; applyTheme(); save(); });
      $('#g-hints', el).onchange = e => { s.hints = e.target.checked; save(); };
      $('#g-adapt', el).onchange = e => { s.adaptive = e.target.checked; save(); };
      $('#g-chal', el).onchange = e => { s.challenge = e.target.checked; if (s.challenge) u.hearts = 3; save(); updatePracticeUI(); };
      $('#g-sound', el).onchange = e => { data.prefs.sound = e.target.checked; save(); sound('cue'); };
      $('[data-done]', el).onclick = () => { m.close(); updatePracticeUI(); };
      $('[data-keys]', el).onclick = () => { m.close(); showShortcuts(); };
      $('[data-recital]', el).onclick = () => { m.close(); endReading(); renderRecital(); };
      $('[data-restart]', el).onclick = async () => {
        m.close();
        if (await confirmModal({ title: 'Start over?', text: `Every word of this ${scene ? 'scene' : 'script'} becomes visible again, back to the read-through.`, ok: 'Start over', okClass: '' })) {
          endReading(); u.batches = []; resetRound(u); syncWords(u); save(); updatePracticeUI(); startReading();
        }
      };
      bindVoiceSettings(el, m);
    },
  });
}

/* ----------------------------- Voice (SPEC 6.6) -----------------------------
   One reading per covered set: it starts when the set changes (next or previous rehearsal, repeat,
   start over, another scene) and ends at rehearsal complete. ui.rv holds it:
     voice     the voice session (ui/voice.js)
     said      covered words the mic heard right · missed: covered words said wrong or skipped
     cursor    the word the user should say next · curEl: where the caret is
   Leaving the screen throws the reading away (with its voice results). */

function newReading() {
  const t = curText(), u = curUnit();
  const rv = ui.rv = { said: new Set(), missed: new Set(), cursor: u.from, curEl: null, endTimer: null, voice: null };
  rv.voice = createVoice({
    words: ui.words, from: u.from, to: u.to, lang: scriptLang(t, ui.words),
    isCovered: stillCovered, startAt: () => rv.cursor,
    onWord: (i, status) => heard(rv, i, status),
    onCursor: i => voiceCursor(rv, i),
    onStuck: (i, level) => {
      if (!stillCovered(i)) return;
      // Stuck: the cue first (if cues are on and it wasn't given yet), then the word
      if (level === 1 && curText().settings.hints && !curUnit().hinted.includes(i)) giveCue(i); else givePrompt(i);
    },
    onMic: () => setCaret(rv.cursor),
  });
  return rv;
}
// A new covered set: a new reading, with the mic back on if the user had it on
function startReading() { newReading().voice.autoStart(); }
// The rehearsal-complete sheet was closed without a choice: the same rehearsal, read again
// (the voice results of the reading that just ended are gone, so the words are covered again)
function readAgain() { endReading(); syncWords(curUnit()); startReading(); }
function endReading() {
  const rv = ui.rv;
  if (!rv) return;
  ui.rv = null;
  clearTimeout(rv.endTimer);
  if (rv.curEl) rv.curEl.classList.remove('cur');
  rv.voice.discard();
}
// End of the reading: mic off and the voice report (null if the mic wasn't used or heard nothing)
async function finishReading() {
  const rv = ui.rv;
  if (!rv || !rv.voice.used) return null;
  clearTimeout(rv.endTimer);
  if (rv.curEl) { rv.curEl.classList.remove('cur'); rv.curEl = null; }
  const results = await rv.voice.finish();
  if (ui.rv !== rv || !results) return null;
  const u = curUnit(), aid = new Map();
  u.hinted.forEach(i => aid.set(i, 'cue'));
  u.peeked.forEach(i => aid.set(i, 'prompt'));
  const report = buildReport({ words: ui.words, from: u.from, to: u.to, results, covered: hiddenSet(u), aid });
  if (report) showFinalStyles(report.status);
  return report;
}
const heardAs = i => (ui.rv ? (ui.rv.said.has(i) ? 'said' : ui.rv.missed.has(i) ? 'miss' : undefined) : undefined);
// The mic heard covered word i right ('said') or not ('wrong' / 'skipped'). Visible words get no style.
function heard(rv, i, status) {
  const u = curUnit();
  if (!hiddenSet(u).has(i) || u.peeked.includes(i)) return;   // a prompted word keeps its style
  const was = heardAs(i), now = status === 'said' ? 'said' : 'miss';
  if (was === now) return;
  rv.said.delete(i); rv.missed.delete(i);
  (now === 'said' ? rv.said : rv.missed).add(i);
  showWord(i);
}
function voiceCursor(rv, i) {
  rv.cursor = i;
  setCaret(i);
  const u = curUnit();
  clearTimeout(rv.endTimer);
  // Past the last word: rehearsal complete opens on its own, unless a window is open
  if (i >= u.to) rv.endTimer = setTimeout(() => { if (ui.rv === rv && !modalStack.length) onNext(); }, END_DELAY_MS);
}
// The follow-along caret before the next word to say (only while the mic is on, if turned on)
function setCaret(i) {
  const rv = ui.rv;
  if (!rv) return;
  if (rv.curEl) rv.curEl.classList.remove('cur');
  rv.curEl = null;
  const el = ui.els[i];
  if (!el || !rv.voice.on || !data.prefs.voice.cursor) return;
  el.classList.add('cur'); rv.curEl = el;
  el.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}
// The mic button or the M key
export function toggleRehearsalMic() { if (ui.rv) ui.rv.voice.toggle(); }

// The voice part of the settings sheet (SPEC 6.11, 6.12)
function voiceSettingsHTML() {
  if (!speechSupported) return '<span class="lbl">Voice practice</span><p class="muted">Voice practice works in Chrome, Edge and Safari.</p>';
  const v = data.prefs.voice;
  return `<div class="group">
    <div class="item">${toggleHTML('g-voice', 'Voice practice', 'Read aloud with the mic on: the covered words you say uncover themselves', v.enabled)}</div>
    <div class="item"><span class="lbl">Prompt me when I'm stuck</span>${segHTML('stall', [['0', 'Off'], ['2000', '2 s'], ['3000', '3 s'], ['5000', '5 s']], String(v.stallMs))}</div>
    <div class="item">${toggleHTML('g-cursor', 'Follow-along cursor', 'A green caret before the next word to say', v.cursor)}</div>
    ${localSupported ? `<div class="item">${toggleHTML('g-private', 'Private mode', 'Recognize your voice on this device: the audio never leaves it, and it works offline', v.privateMode)}</div>` : ''}
  </div>`;
}
function bindVoiceSettings(el, m) {
  if (!speechSupported) return;
  const v = data.prefs.voice;
  // Turning voice on closes the sheet and turns the mic on (after the first-use sheet the first time)
  $('#g-voice', el).onchange = e => {
    const rv = ui.rv;
    if (e.target.checked) { m.close(); if (rv && !rv.voice.on) rv.voice.toggle(); else { v.enabled = true; save(); } }
    else if (rv && rv.voice.on) rv.voice.toggle();
    else { v.enabled = false; save(); }
  };
  bindSeg(el, 'stall', val => { v.stallMs = +val; save(); });
  $('#g-cursor', el).onchange = e => { v.cursor = e.target.checked; save(); if (ui.rv) setCaret(ui.rv.cursor); };
  const priv = $('#g-private', el);
  if (priv) priv.onchange = async e => {
    const before = v.privateMode;
    if (!e.target.checked) v.privateMode = false;
    else {
      // The speech model may have to be downloaded first: allowed now, since the user just tapped
      priv.disabled = true;
      const ok = await setupPrivateMode(scriptLang(curText(), ui.words), { byUser: true, fromSettings: true });
      priv.disabled = false;
      priv.checked = ok; v.privateMode = ok;
      if (ok) toast('Private mode is on. The audio stays on this device.');
    }
    save();
    // A reading keeps the mode it started with: start the reading again in the new mode
    // (the mic comes back on if voice is on)
    if (ui.rv && v.privateMode !== before) readAgain();
  };
}
