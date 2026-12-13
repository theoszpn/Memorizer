/* Practice screen: levels, peeks and hints, hearts, level complete, settings sheet. */

import { STEP_MIN, STEP_MAX, STEP_DELTA, XP, STYLE_OPTS } from '../config.js';
import { clamp, fmtNum } from '../helpers.js';
import { save, data, getText } from '../store.js';
import { ui, curText, curUnit, persistSession } from '../session.js';
import { tokenize } from '../text.js';
import { level, hiddenCount, hiddenSet, ensureProgress, nextBatch, unitLabel } from '../levels.js';
import { addXP, markPracticed } from '../game.js';
import { $, app, esc, reducedMotion, toast, floatXP, applyTheme, openModal, confirmModal, showShortcuts } from './common.js';
import { sound } from './effects.js';
import { mascot } from './mascot.js';
import { sliderHTML, bindSlider, segHTML, bindSeg, toggleHTML } from './controls.js';
import { renderHome } from './library.js';
import { renderMastery } from './curtain.js';
import { renderRecital } from './performance.js';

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
// first letter (.f) + rest (.r) so the first-letter hint keeps the same width.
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
export function setWordState(el, hidden, peeked, hinted) {
  const h = hidden && !peeked;
  el.classList.toggle('h', h);
  el.classList.toggle('p', hidden && peeked);
  el.classList.toggle('hint', h && hinted);
  if (h) {
    el.tabIndex = 0; el.setAttribute('role', 'button');
    el.setAttribute('aria-label', hinted ? `Hidden word starting with ${el.firstChild.textContent}, press to reveal` : 'Hidden word, press to reveal');
  } else { el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label'); }
}
// Apply the unit's state to the word elements. Newly hidden words ripple in one by one.
function syncWords(u, fresh) {
  const hid = hiddenSet(u), pk = new Set(u.peeked), hn = new Set(u.hinted);
  const ripple = [];
  for (let i = u.from; i < u.to; i++) {
    const el = ui.els[i];
    if (fresh && fresh.has(i)) { ripple.push(el); continue; }
    setWordState(el, hid.has(i), pk.has(i), hn.has(i));
  }
  const step = reducedMotion.matches ? 0 : Math.min(14, 700 / Math.max(1, ripple.length));
  ripple.forEach((el, j) => setTimeout(() => {
    setWordState(el, true, false, false);
    if (!reducedMotion.matches) { el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 950); }
  }, j * step));
}

function pathHTML(p) {
  return p.units.map((u, k) => {
    const unlocked = k === 0 || p.units[k - 1].done || u.done || k === p.current;
    const cls = ['node', u.type === 'chain' ? 'chain' : '', u.done ? 'done' : '', k === p.current ? 'cur' : '', unlocked ? '' : 'locked'].join(' ');
    const content = k === p.current ? u.label : u.done ? '✓' : unlocked ? u.label : '🔒';
    const link = k ? `<span class="link ${u.done || p.units[k - 1].done ? 'done' : ''}"></span>` : '';
    return `${link}<button class="${cls}" data-unit="${k}" ${unlocked ? '' : 'aria-disabled="true"'} title="${unitLabel(u)}" aria-label="${unitLabel(u)}${u.done ? ', done' : ''}${unlocked ? '' : ', locked'}">${content}</button>`;
  }).join('');
}

export function renderPractice() {
  const t = curText(), p = t.progress, u = curUnit();
  ui.screen = 'practice'; persistSession();
  app.innerHTML = `<div class="screen practice">
    <div class="topbar">
      <button class="icon-btn" data-close aria-label="Back to library">✕</button>
      <div class="pbar" role="progressbar" aria-label="Words hidden" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <div class="hearts" title="Hearts">❤️ <span></span></div>
    </div>
    <p class="ptitle">${esc(t.title)}</p>
    ${p.units.length > 1 ? `<nav class="path" aria-label="Parts of the text">${pathHTML(p)}</nav>` : ''}
    <div class="levelrow" aria-live="polite">
      <span class="lvl-badge"></span><span class="lvl-sub"></span>
      ${u.type !== 'full' ? `<span class="chip">${u.type === 'chain' ? '🔗' : '📖'} ${unitLabel(u)}</span>` : ''}
      <span class="chip" data-peeks></span><span class="chip" data-stepchip></span><span class="chip combo" data-combo></span>
    </div>
    <div class="card textcard" id="txt"></div>
    <p class="kbd-hint">Tap a hidden word to peek<span class="keys"> · <kbd>→</kbd> next · <kbd>←</kbd> back · <kbd>H</kbd> hint · </span>
      <button class="linkbtn" data-keys>shortcuts</button></p>
  </div>
  <div class="actionbar"><div class="inner">
    <button class="btn ghost" data-prev aria-label="Previous level">◀<span class="hide-sm">&nbsp;Back</span></button>
    <button class="btn lg grow" data-next>Next level</button>
    <button class="icon-btn" data-gear aria-label="Settings" title="Settings">⚙️</button>
  </div></div>`;

  ui.dom = {
    bar: $('.pbar > i'), barWrap: $('.pbar'), hearts: $('.hearts'), heartsN: $('.hearts span'),
    badge: $('.lvl-badge'), sub: $('.lvl-sub'), peeks: $('[data-peeks]'), stepChip: $('[data-stepchip]'),
    combo: $('[data-combo]'), prev: $('[data-prev]'), next: $('[data-next]'), txt: $('#txt'),
  };
  renderWords(ui.dom.txt, u.from, u.to);
  syncWords(u);
  updatePracticeUI(false);

  $('[data-close]').onclick = () => { save(); renderHome(); };
  ui.dom.prev.onclick = onPrev;
  ui.dom.next.onclick = onNext;
  $('[data-gear]').onclick = openGear;
  $('[data-keys]').onclick = showShortcuts;
  ui.dom.txt.addEventListener('click', e => { const w = e.target.closest('.w.h'); if (w) tapWord(+w.dataset.i); });
  ui.dom.txt.addEventListener('keydown', e => {
    const w = e.target.closest && e.target.closest('.w.h');
    if (w && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); tapWord(+w.dataset.i); }
  });
  const path = $('.path');
  if (path) {
    path.addEventListener('click', e => {
      const b = e.target.closest('[data-unit]');
      if (!b || b.getAttribute('aria-disabled')) return;
      p.current = +b.dataset.unit; save(); renderPractice();
    });
    const cur = $('.node.cur', path);
    if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
}

function updatePracticeUI(animate = true) {
  const t = curText(), u = curUnit(), d = ui.dom;
  const total = u.to - u.from, hidden = hiddenCount(u), pct = total ? hidden / total * 100 : 0;
  const old = parseFloat(d.bar.style.width) || 0;
  d.bar.style.width = pct + '%';
  if (animate && pct > old + .1 && !reducedMotion.matches) { d.bar.classList.remove('shine'); void d.bar.offsetWidth; d.bar.classList.add('shine'); }
  d.barWrap.setAttribute('aria-valuenow', String(Math.round(pct)));
  const lvlText = `Level ${level(u)}`;
  if (animate && d.badge.textContent && d.badge.textContent !== lvlText) { d.badge.classList.remove('bump'); void d.badge.offsetWidth; d.badge.classList.add('bump'); }
  d.badge.textContent = lvlText;
  d.sub.textContent = `${hidden} / ${total} words hidden`;
  d.peeks.textContent = `👀 ${fmtNum(u.peeks)} peek${u.peeks === 1 ? '' : 's'}`;
  d.stepChip.textContent = `Step ${t.settings.step}%`;
  d.combo.hidden = ui.combo < 2;
  d.combo.textContent = `✨ Combo ×${ui.combo}`;
  d.hearts.hidden = !t.settings.challenge;
  d.heartsN.textContent = u.hearts;
  d.prev.disabled = level(u) === 0;
  const all = hidden >= total;
  d.next.textContent = all ? 'I recited it all! 🎉' : 'Next level';
  d.next.classList.toggle('gold', all);
}

// Tap on a hidden word: first-letter hint (if enabled), then full reveal
function tapWord(i) {
  const t = curText(), u = curUnit();
  if (!hiddenSet(u).has(i) || u.peeked.includes(i)) return;
  const el = ui.els[i];
  if (t.settings.hints && !u.hinted.includes(i)) {
    u.hinted.push(i); u.peeks += .5; sound('hint');
  } else {
    u.peeks += u.hinted.includes(i) ? .5 : 1;
    u.peeked.push(i); sound('pop');
    loseHeart(u);
  }
  setWordState(el, true, u.peeked.includes(i), u.hinted.includes(i));
  if (!reducedMotion.matches) { el.classList.remove('popping'); void el.offsetWidth; el.classList.add('popping'); }
  save(); updatePracticeUI();
}
export function hintNext() {
  const u = curUnit(), hid = hiddenSet(u);
  for (let i = u.from; i < u.to; i++) {
    if (hid.has(i) && !u.peeked.includes(i) && !u.hinted.includes(i)) {
      u.hinted.push(i); u.peeks += .5; sound('hint');
      setWordState(ui.els[i], true, false, true);
      ui.els[i].scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      save(); updatePracticeUI(); return;
    }
  }
  toast('No hidden word left to hint');
}
function loseHeart(u) {
  if (!curText().settings.challenge) return;
  if (u.hearts > 0) u.hearts--;
  sound('blip');
  const h = ui.dom.hearts; h.classList.remove('shake'); void h.offsetWidth; h.classList.add('shake');
  if (u.hearts === 0) setTimeout(outOfHearts, 350);
}
function outOfHearts() {
  openModal({
    html: `<div class="center">${mascot('oops', 96)}<h2>Out of hearts!</h2><p class="muted">No worries, this is just practice. What do you want to do?</p></div>
      <div class="acts">
        <button class="btn" data-repeat data-autofocus>↻ Repeat this level</button>
        <button class="btn ghost" data-back ${level(curUnit()) ? '' : 'disabled'}>◀ Go back one level</button>
        <button class="btn text" data-keep>Keep going anyway</button>
      </div>`,
    onMount(el, m) {
      $('[data-repeat]', el).onclick = () => { m.close(); repeatLevel(); };
      $('[data-back]', el).onclick = () => { m.close(); onPrev(); };
      $('[data-keep]', el).onclick = () => m.close();
    },
  });
}
function resetRound(u) { u.peeked = []; u.hinted = []; u.peeks = 0; u.hearts = 3; }
function repeatLevel() {
  const u = curUnit();
  resetRound(u); syncWords(u); save(); updatePracticeUI();
  toast('Same words, one more time! 💪');
}

export function onPrev() {
  const u = curUnit();
  if (!level(u)) return;
  u.batches.pop(); resetRound(u); syncWords(u); save(); updatePracticeUI();
}
export function onNext() {
  const u = curUnit();
  if (hiddenCount(u) >= u.to - u.from) return completeUnit();
  if (level(u) === 0) return finishRound('good');   // nothing hidden yet: no rating needed
  showLevelComplete();
}
// Called once the user finishes reading a level
function finishRound(rating) {
  const t = curText(), p = t.progress, u = curUnit();
  const clean = level(u) > 0 && u.peeks === 0;
  const gained = XP.level + (clean ? XP.noPeek : 0);
  addXP(gained); p.levelsDone++; p.totalPeeks += u.peeks;
  if (level(u) > 0) ui.combo = clean ? ui.combo + 1 : 0;
  markPracticed();
  if (rating === 'easy' || rating === 'hard') {
    const before = t.settings.step;
    t.settings.step = clamp(before + (rating === 'easy' ? STEP_DELTA : -STEP_DELTA), STEP_MIN, STEP_MAX);
    if (t.settings.step !== before) toast(`Pace: ${t.settings.step}% of words per level`);
  }
  floatXP(gained);
  if (rating === 'repeat') { repeatLevel(); save(); return; }
  advanceLevel(u);
}
function advanceLevel(u) {
  const t = curText();
  const chosen = nextBatch(u, ui.words, t.settings.step, t.settings.style);
  u.batches.push(chosen);
  resetRound(u);
  syncWords(u, new Set(chosen));
  save(); updatePracticeUI();
}
function showLevelComplete() {
  const t = curText(), u = curUnit();
  const hidden = hiddenCount(u), clean = u.peeks === 0;
  const xp = XP.level + (clean ? XP.noPeek : 0), ratio = hidden ? u.peeks / hidden : 0;
  const tip = clean ? 'Zero peeks! Feeling confident? Try Easy to speed up.'
    : ratio > .2 ? 'Lots of peeks this round. Maybe pick Hard?' : 'Solid round. Keep the rhythm going!';
  sound('chime');
  openModal({
    html: `<div class="lc-top">${mascot('cheer', 84, 'hop')}<div><h2>Level ${level(u)} done!</h2>
        <p class="muted">${clean ? 'No peeks · ' : `${fmtNum(u.peeks)} peek${u.peeks === 1 ? '' : 's'} · `}<b style="color:var(--gold-text)">+${xp} XP</b></p></div></div>
      ${t.settings.adaptive ? `<p class="q">How did that round go?</p>
        <div class="rate">
          <button class="rate-btn" data-r="easy"><span class="em">😌</span><b>Easy</b><small>+${STEP_DELTA}% words</small></button>
          <button class="rate-btn" data-r="good" data-autofocus><span class="em">🙂</span><b>Good</b><small>same pace</small></button>
          <button class="rate-btn" data-r="hard"><span class="em">😅</span><b>Hard</b><small>−${STEP_DELTA}% words</small></button>
        </div>` : `<div class="acts"><button class="btn lg" data-r="good" data-autofocus>Continue</button></div>`}
      <p class="tip">💡 ${tip}</p>
      <div class="center"><button class="btn text" data-r="repeat">↻ Repeat this level</button></div>`,
    onMount(el, m) {
      el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { m.close(); finishRound(b.dataset.r); });
    },
  });
}
function completeUnit() {
  const t = curText(), p = t.progress, u = curUnit();
  const clean = u.peeks === 0;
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
  sound('chime'); floatXP(gained);
  const next = p.units[p.current + 1];
  openModal({
    html: `<div class="center">${mascot('cheer', 100, 'hop')}
        <h2>${u.type === 'chain' ? `Parts ${u.label} linked! 🔗` : `Part ${u.label} learned! 🎉`}</h2>
        <p class="muted">+${gained} XP · Next up: <b>${unitLabel(next)}</b></p></div>
      <div class="acts"><button class="btn lg" data-c data-autofocus>Continue</button></div>`,
    onDismiss: () => { p.current++; save(); renderPractice(); },
    onMount(el, m) { $('[data-c]', el).onclick = () => { m.close(); p.current++; save(); renderPractice(); }; },
  });
}
function openGear() {
  const t = curText(), s = t.settings, p = t.progress, u = curUnit();
  openModal({
    html: `<h2>Settings</h2>
      <div class="group">${sliderHTML(s.step)}</div>
      <div class="group"><span class="lbl">Hiding style</span>${segHTML('style', STYLE_OPTS, s.style)}</div>
      <div class="group">
        ${toggleHTML('g-hints', 'First-letter hints', 'First tap shows the first letter, second tap the word', s.hints)}
        ${toggleHTML('g-adapt', 'Adaptive difficulty', 'Rate each round to speed up or slow down', s.adaptive)}
        ${toggleHTML('g-chal', 'Challenge mode', '3 hearts per level. Each full peek costs one', s.challenge)}
        ${toggleHTML('g-sound', 'Sound effects', '', data.prefs.sound)}
      </div>
      <div class="group"><span class="lbl">Theme</span>${segHTML('theme', [['auto', '🌓 Auto'], ['light', '☀️ Light'], ['dark', '🌙 Dark']], data.prefs.theme)}</div>
      <div class="acts">
        ${p.masteredCount ? '<button class="btn blue" data-recital>🎤 Final recital</button>' : ''}
        <button class="btn ghost" data-restart>↺ Restart ${p.units.length > 1 ? 'this part' : ''} from level 0</button>
        <button class="btn ghost" data-keys>⌨️ Keyboard shortcuts</button>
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
      $('#g-sound', el).onchange = e => { data.prefs.sound = e.target.checked; save(); sound('pop'); };
      $('[data-done]', el).onclick = () => { m.close(); updatePracticeUI(); };
      $('[data-keys]', el).onclick = () => { m.close(); showShortcuts(); };
      const rec = $('[data-recital]', el);
      if (rec) rec.onclick = () => { m.close(); renderRecital(); };
      $('[data-restart]', el).onclick = async () => {
        m.close();
        if (await confirmModal({ title: 'Restart from level 0?', text: 'All words of this part become visible again.', ok: 'Restart', okClass: 'blue', mood: 'happy' })) {
          u.batches = []; resetRound(u); syncWords(u); save(); updatePracticeUI();
        }
      };
    },
  });
}
