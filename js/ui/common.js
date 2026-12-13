/* Shared UI helpers: DOM shortcuts, toasts, theme, modals. */

import { data } from '../store.js';
import { mascot } from './mascot.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const app = $('#app');
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function toast(msg, ms = 2200) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms);
}
export function floatXP(n) {
  if (n <= 0) return;
  const el = document.createElement('div');
  el.className = 'xpfloat'; el.textContent = `+${n} XP`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

export function applyTheme() {
  const t = data.prefs.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}
export const THEME_ICON = { auto: '🌓', light: '☀️', dark: '🌙' };

/* ---------------------------- 6. MODALS ---------------------------- */
export const modalStack = [];
export function openModal({ html, onMount, dismissible = true, onDismiss, focusDialog = false }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const m = {
    ov, dismissible, prevFocus: document.activeElement,
    close(dismissed = false) {
      const k = modalStack.indexOf(m);
      if (k < 0) return;
      modalStack.splice(k, 1);
      ov.classList.add('closing');
      setTimeout(() => ov.remove(), 180);
      if (dismissed && onDismiss) onDismiss();
      if (m.prevFocus && document.contains(m.prevFocus)) m.prevFocus.focus({ preventScroll: true });
    },
  };
  ov.addEventListener('mousedown', e => { if (e.target === ov && dismissible) m.close(true); });
  $('#modal-root').appendChild(ov);
  modalStack.push(m);
  if (onMount) onMount(ov.firstElementChild, m);
  // focusDialog: focus the window itself, so a key the user is still pressing
  // (e.g. Space during the recital) can't accidentally click a button
  const dlg = ov.firstElementChild;
  if (focusDialog) { dlg.tabIndex = -1; dlg.style.outline = 'none'; dlg.focus({ preventScroll: true }); }
  else { const f = ov.querySelector('[data-autofocus]') || ov.querySelector('button, input'); if (f) f.focus({ preventScroll: true }); }
  return m;
}
export function confirmModal({ title, text, ok = 'Yes', okClass = 'red', cancel = 'Cancel', mood = 'oops' }) {
  return new Promise(resolve => {
    openModal({
      html: `<div class="center">${mascot(mood, 80)}<h2>${title}</h2><p class="muted">${text}</p></div>
        <div class="acts"><button class="btn ${okClass}" data-ok>${ok}</button><button class="btn ghost" data-cancel data-autofocus>${cancel}</button></div>`,
      onDismiss: () => resolve(false),
      onMount(el, m) {
        $('[data-ok]', el).onclick = () => { m.close(); resolve(true); };
        $('[data-cancel]', el).onclick = () => { m.close(); resolve(false); };
      },
    });
  });
}
export function showShortcuts() {
  openModal({
    html: `<h2>⌨️ Keyboard shortcuts</h2>
      <div class="shortcuts">
        <span><kbd>→</kbd> <kbd>Enter</kbd></span><span>Next level / continue</span>
        <span><kbd>←</kbd></span><span>Previous level</span>
        <span><kbd>H</kbd></span><span>First-letter hint on the next hidden word</span>
        <span><kbd>Space</kbd></span><span>Next word (final recital)</span>
        <span><kbd>M</kbd></span><span>Microphone on/off (final recital)</span>
        <span><kbd>Esc</kbd></span><span>Close a window</span>
        <span><kbd>Tab</kbd></span><span>Move between hidden words, then <kbd>Enter</kbd> to peek</span>
      </div>
      <div class="acts"><button class="btn" data-x data-autofocus>Got it</button></div>`,
    onMount(el, m) { $('[data-x]', el).onclick = () => m.close(); },
  });
}
