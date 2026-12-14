/* Curtain call: shown when the whole script is covered and the last rehearsal is done. */

import { fmtNum, fmtDur } from '../helpers.js';
import { save, data } from '../store.js';
import { ui, curText } from '../session.js';
import { buildProgress } from '../levels.js';
import { $, app, esc } from './common.js';
import { sound } from './effects.js';
import { icon } from './icons.js';
import { renderHome } from './library.js';
import { renderPractice } from './rehearsal.js';
import { renderRecital } from './performance.js';

// gainedNow: the applause of this last rehearsal (already counted in p.xpEarned)
export function renderMastery(gainedNow) {
  const t = curText(), p = t.progress;
  ui.screen = 'mastery';
  data.session = { screen: 'home' }; save();
  app.innerHTML = `<div class="screen mastery">
    <div class="mark">${icon('check', 34)}</div>
    <h1>Show-ready</h1>
    <p class="lead">You know “${esc(t.title)}” by heart.</p>
    <div class="group statlist">
      <div class="item"><span>Applause earned</span><b style="color:var(--accent-text)">${p.xpEarned}</b></div>
      <div class="item"><span>Time rehearsing</span><b>${fmtDur(p.timeSpent)}</b></div>
      <div class="item"><span>Rehearsals</span><b>${p.levelsDone}</b></div>
      <div class="item"><span>Prompts</span><b>${fmtNum(p.totalPeeks)}</b></div>
    </div>
    <div class="acts">
      <button class="btn lg" data-recital>${icon('performance')}Give the performance</button>
      <button class="btn secondary" data-again>Rehearse again</button>
      <button class="btn plain" data-home>Back to library</button>
    </div>
  </div>`;
  sound('curtain');
  $('[data-home]').onclick = () => renderHome();
  $('[data-recital]').onclick = () => renderRecital();
  $('[data-again]').onclick = () => { t.progress = buildProgress(t, ui.words, p); save(); ui.combo = 0; renderPractice(); };
  $('[data-recital]').focus();
}
