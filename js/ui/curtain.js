/* Mastery screen, shown when a text is fully learned. */

import { fmtNum, fmtDur } from '../helpers.js';
import { save, data } from '../store.js';
import { ui, curText } from '../session.js';
import { buildProgress } from '../levels.js';
import { $, app, esc, floatXP } from './common.js';
import { sound, confetti } from './effects.js';
import { mascot } from './mascot.js';
import { renderHome } from './library.js';
import { renderPractice } from './rehearsal.js';
import { renderRecital } from './performance.js';

export function renderMastery(gainedNow) {
  const t = curText(), p = t.progress;
  ui.screen = 'mastery';
  data.session = { screen: 'home' }; save();
  app.innerHTML = `<div class="screen mastery">
    ${mascot('cheer', 150, 'hop')}
    <h1>Text mastered!</h1>
    <p class="lead">You can now recite “${esc(t.title)}” from memory.</p>
    <div class="statgrid">
      <div class="sbox gold" style="--c:var(--gold)"><div class="h">XP earned</div><div class="v">⚡ ${p.xpEarned}</div></div>
      <div class="sbox" style="--c:var(--blue)"><div class="h">Time</div><div class="v">⏱ ${fmtDur(p.timeSpent)}</div></div>
      <div class="sbox" style="--c:var(--green)"><div class="h">Levels</div><div class="v">🧩 ${p.levelsDone}</div></div>
      <div class="sbox" style="--c:var(--orange)"><div class="h">Peeks</div><div class="v">👀 ${fmtNum(p.totalPeeks)}</div></div>
    </div>
    <div class="acts">
      <button class="btn lg blue" data-recital>🎤 Final recital</button>
      <button class="btn lg ghost" data-again>↻ Practice again</button>
      <button class="btn lg" data-home data-autofocus>Back to library</button>
    </div>
  </div>`;
  floatXP(gainedNow);
  confetti(); sound('fanfare');
  $('[data-home]').onclick = () => renderHome();
  $('[data-recital]').onclick = () => renderRecital();
  $('[data-again]').onclick = () => { t.progress = buildProgress(t, ui.words, p); save(); ui.combo = 0; renderPractice(); };
  $('[data-home]').focus();
}
