/* Entry point: keyboard shortcuts, practice timer, startup. */

import { save, data, getText } from './store.js';
import { ui, curText } from './session.js';
import { applyTheme, modalStack, showShortcuts } from './ui/common.js';
import { renderHome } from './ui/library.js';
import { openPractice, hintNext, onPrev, onNext, toggleRehearsalMic } from './ui/rehearsal.js';
import { recitalNext, toggleMic } from './ui/performance.js';
import { registerServiceWorker } from './pwa.js';

const isTyping = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
document.addEventListener('keydown', e => {
  if (modalStack.length) {
    const top = modalStack[modalStack.length - 1];
    if (e.key === 'Escape' && top.dismissible) { e.preventDefault(); top.close(true); }
    return;
  }
  if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  const onButton = e.target.closest && e.target.closest('button, [role=button]');
  if (ui.screen === 'practice') {
    if (e.key === 'ArrowRight' || (e.key === 'Enter' && !onButton)) { e.preventDefault(); onNext(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); onPrev(); }
    else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); hintNext(); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); toggleRehearsalMic(); }
    else if (e.key === '?') showShortcuts();
  } else if (ui.screen === 'recital') {
    if (e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); recitalNext(); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); toggleMic(); }
  }
});

// Count practice time (only while the practice screen is visible)
let ticks = 0;
setInterval(() => {
  if (ui.screen !== 'practice' || document.hidden) return;
  const t = curText();
  if (t && t.progress) { t.progress.timeSpent += 1000; if (++ticks % 15 === 0) save(); }
}, 1000);
window.addEventListener('pagehide', save);

applyTheme();
const sess = data.session || {};
if (sess.screen === 'practice' && getText(sess.textId)) openPractice(sess.textId);
else renderHome();
registerServiceWorker();
