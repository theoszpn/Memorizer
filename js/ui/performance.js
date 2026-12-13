/* Final recital: everything is hidden; the user recites and presses Space to check each word in order. */

import { WPM, XP } from '../config.js';
import { fmtDur, fmtClock } from '../helpers.js';
import { save } from '../store.js';
import { ui, curText } from '../session.js';
import { addXP, markPracticed } from '../game.js';
import { $, app, esc, reducedMotion, floatXP, openModal } from './common.js';
import { sound, confetti } from './effects.js';
import { mascot } from './mascot.js';
import { renderHome } from './library.js';
import { renderWords, setWordState, renderPractice } from './rehearsal.js';

export function renderRecital() {
  const t = curText(), N = ui.words.length;
  ui.screen = 'recital';
  if (ui.recital && ui.recital.timer) clearInterval(ui.recital.timer);
  ui.recital = { revealed: new Set(), cursor: 0, start: null, timer: null, outOfOrder: 0, finished: false };
  app.innerHTML = `<div class="screen recital">
    <div class="topbar">
      <button class="icon-btn" data-close aria-label="Back to practice">✕</button>
      <div class="pbar" role="progressbar" aria-label="Words recited" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <span class="chip timer" data-timer>0:00</span>
    </div>
    <p class="ptitle">🎤 Final recital · ${esc(t.title)}</p>
    <p class="muted" style="margin:6px 0 14px">Recite the whole text out loud. Press <kbd>Space</kbd> or tap <b>Next word</b> to check yourself word by word. Target time ≈ ${fmtDur(N / WPM * 60000)}.</p>
    <div class="card textcard" id="txt"></div>
  </div>
  <div class="actionbar"><div class="inner">
    <button class="btn ghost" data-restart aria-label="Restart recital">↺<span class="hide-sm">&nbsp;Restart</span></button>
    <button class="btn lg blue grow" data-nextword>Next word</button>
  </div></div>`;
  const txt = $('#txt');
  renderWords(txt, 0, N);
  ui.els.forEach(el => setWordState(el, true, false, false));
  moveCursor();
  $('[data-close]').onclick = () => { stopRecitalTimer(); renderPractice(); };
  $('[data-restart]').onclick = () => renderRecital();
  $('[data-nextword]').onclick = recitalNext;
  txt.addEventListener('click', e => { const w = e.target.closest('.w.h'); if (w) recitalReveal(+w.dataset.i); });
  txt.addEventListener('keydown', e => {
    const w = e.target.closest && e.target.closest('.w.h');
    if (w && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); recitalReveal(+w.dataset.i); }
  });
}
function moveCursor() {
  const r = ui.recital;
  if (ui.els[r.cursor]) ui.els[r.cursor].classList.remove('cur');
  while (r.cursor < ui.words.length && r.revealed.has(r.cursor)) r.cursor++;
  const el = ui.els[r.cursor];
  if (el) { el.classList.add('cur'); el.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' }); }
}
export function recitalNext() { const r = ui.recital; if (r && !r.finished && r.cursor < ui.words.length) recitalReveal(r.cursor); }
function recitalReveal(i) {
  const r = ui.recital;
  if (r.finished || r.revealed.has(i)) return;
  if (!r.start) {
    r.start = Date.now();
    r.timer = setInterval(() => { const tm = $('[data-timer]'); if (tm) tm.textContent = fmtClock(Date.now() - r.start); }, 250);
  }
  const inOrder = i === r.cursor;
  if (!inOrder) r.outOfOrder++;
  r.revealed.add(i);
  const el = ui.els[i];
  el.classList.remove('h', 'cur'); el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label');
  el.classList.add(inOrder ? 'rv' : 'p');
  if (!reducedMotion.matches) el.classList.add('popping');
  sound(inOrder ? 'hint' : 'pop');
  $('.pbar > i').style.width = (r.revealed.size / ui.words.length * 100) + '%';
  moveCursor();
  if (r.revealed.size === ui.words.length) finishRecital();
}
function stopRecitalTimer() { if (ui.recital && ui.recital.timer) clearInterval(ui.recital.timer); }
function finishRecital() {
  const r = ui.recital, t = curText();
  r.finished = true; stopRecitalTimer();
  const took = Date.now() - r.start, target = ui.words.length / WPM * 60000, ratio = took / target;
  const verdict = ratio < .85 ? 'A bit faster than the target. Breathe and slow down on stage!'
    : ratio > 1.25 ? 'Slower than the target. A few more rounds will make it flow.' : 'Right on target! 🎯';
  addXP(XP.recital); markPracticed(); save();
  confetti(); sound('fanfare'); floatXP(XP.recital);
  openModal({
    html: `<div class="center">${mascot(r.outOfOrder ? 'happy' : 'cheer', 100, 'hop')}<h2>Recital complete!</h2>
        <p class="muted">Your time: <b>${fmtDur(took)}</b> · target ≈ ${fmtDur(target)}</p>
        <p>${verdict}</p>
        <p class="muted">${r.outOfOrder ? `👀 ${r.outOfOrder} word${r.outOfOrder === 1 ? '' : 's'} checked out of order` : 'Every word in order. Flawless!'} · +${XP.recital} XP</p></div>
      <div class="acts"><button class="btn lg blue" data-again>↺ Recite again</button><button class="btn lg" data-home>Back to library</button></div>`,
    focusDialog: true,
    onMount(el, m) {
      $('[data-again]', el).onclick = () => { m.close(); renderRecital(); };
      $('[data-home]', el).onclick = () => { m.close(); renderHome(); };
    },
  });
}
