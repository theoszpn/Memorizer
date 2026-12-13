/* Home screen: the library of texts, rename, export and import. */

import { DEFAULT_SETTINGS, LINES, SAMPLE } from '../config.js';
import { uid, pickRandom, dayKey, yesterdayKey, ago } from '../helpers.js';
import { validData, migrate, normalize, save, data, setData, getText } from '../store.js';
import { ui, persistSession } from '../session.js';
import { countWords } from '../text.js';
import { textPct } from '../levels.js';
import { shownStreak } from '../game.js';
import { $, app, esc, toast, applyTheme, THEME_ICON, openModal, confirmModal } from './common.js';
import { mascot } from './mascot.js';
import { renderEditor } from './editor.js';
import { openPractice } from './rehearsal.js';

function ringSVG(pct, mastered) {
  const r = 20, c = 2 * Math.PI * r;
  return `<svg class="ring" width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
    <circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--border)" stroke-width="7"/>
    <circle cx="27" cy="27" r="${r}" fill="none" stroke="${mastered ? 'var(--gold)' : 'var(--green-bright)'}" stroke-width="7"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90 27 27)"/>
    <text x="27" y="31.5" text-anchor="middle" font-size="${mastered ? 15 : 12}" font-weight="900" fill="currentColor">${mastered ? '👑' : Math.round(pct * 100) + '%'}</text>
  </svg>`;
}
export function renderHome() {
  ui.screen = 'home'; ui.textId = null; persistSession();
  const streak = shownStreak();
  const atRisk = data.streak.lastDay === yesterdayKey() && streak > 0;
  const line = !data.texts.length ? 'Paste your first script to start learning!'
    : atRisk ? 'Keep your streak alive! One level today is enough.' : pickRandom(LINES);
  const cards = data.texts.slice().sort((a, b) => (b.lastPracticed || b.createdAt) - (a.lastPracticed || a.createdAt)).map(t => {
    const mastered = !!(t.progress && t.progress.masteredCount);
    return `<div class="card tcard" data-open="${t.id}" tabindex="0" role="button" aria-label="Open ${esc(t.title)}">
      ${ringSVG(textPct(t), t.progress && t.progress.mastered)}
      <div class="meta"><div class="ttl">${esc(t.title)}</div>
        <div class="sub"><span>${countWords(t.content)} words</span>·<span>${ago(t.lastPracticed)}</span>${mastered ? '<span class="badge gold">Mastered</span>' : ''}</div></div>
      <div class="tacts">
        <button class="icon-btn sm" data-edit="${t.id}" aria-label="Edit text" title="Edit text">✏️</button>
        <button class="icon-btn sm" data-rename="${t.id}" aria-label="Rename" title="Rename">🏷️</button>
        <button class="icon-btn sm" data-del="${t.id}" aria-label="Delete" title="Delete">🗑️</button>
      </div></div>`;
  }).join('');
  app.innerHTML = `<div class="screen home">
    <header class="home-head">
      <div class="brand">${mascot('happy', 40)}<span>Gap Memorizer</span></div>
      <div class="stats">
        <span class="stat streak ${streak ? '' : 'off'}" title="Daily streak">🔥 ${streak}</span>
        <span class="stat xp" title="Total XP">⚡ ${data.xp}</span>
        <button class="icon-btn" data-theme aria-label="Change theme" title="Theme: ${data.prefs.theme}">${THEME_ICON[data.prefs.theme]}</button>
      </div>
    </header>
    <section class="hero">${mascot(atRisk ? 'oops' : 'happy', 104)}<div class="bubble">${line}</div></section>
    <button class="btn lg wide" data-new>＋ New text</button>
    <h2 class="section-title">Your texts</h2>
    ${data.texts.length ? `<div class="tlist">${cards}</div>` :
      `<div class="card empty">${mascot('happy', 90)}<p class="muted">No texts yet. Paste a script or try the sample.<br>Coming from the old version? Use <b>Import backup</b> below.</p>
        <button class="btn ghost" data-sample>Try a sample text</button></div>`}
    <div class="backup">
      <button class="btn ghost sm" data-export>⬇️ Export backup</button>
      <button class="btn ghost sm" data-import>⬆️ Import backup</button>
      <input type="file" accept="application/json,.json" hidden data-file>
    </div>
  </div>`;

  app.querySelector('[data-new]').onclick = () => renderEditor(null);
  app.querySelector('[data-theme]').onclick = () => {
    const order = ['auto', 'light', 'dark'];
    data.prefs.theme = order[(order.indexOf(data.prefs.theme) + 1) % 3];
    applyTheme(); save(); renderHome();
    toast(`Theme: ${data.prefs.theme}`);
  };
  const sample = app.querySelector('[data-sample]');
  if (sample) sample.onclick = () => {
    const t = { id: uid(), title: SAMPLE.title, content: SAMPLE.content, createdAt: Date.now(), lastPracticed: null,
      settings: { ...DEFAULT_SETTINGS, chunk: true }, progress: null };
    data.texts.push(t); save(); openPractice(t.id);
  };
  app.querySelector('[data-export]').onclick = exportData;
  const file = app.querySelector('[data-file]');
  app.querySelector('[data-import]').onclick = () => file.click();
  file.onchange = () => { if (file.files[0]) importData(file.files[0]); file.value = ''; };

  app.querySelectorAll('.tcard').forEach(card => {
    const id = card.dataset.open;
    card.addEventListener('click', e => { if (!e.target.closest('button')) openPractice(id); });
    card.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); openPractice(id); } });
  });
  app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => renderEditor(b.dataset.edit));
  app.querySelectorAll('[data-rename]').forEach(b => b.onclick = () => renameText(b.dataset.rename));
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const t = getText(b.dataset.del);
    if (await confirmModal({ title: 'Delete this text?', text: `“${esc(t.title)}” and its progress will be gone for good.`, ok: 'Delete' })) {
      data.texts = data.texts.filter(x => x.id !== t.id); save(); renderHome();
    }
  });
}
function renameText(id) {
  const t = getText(id);
  openModal({
    html: `<h2>Rename</h2><input class="field" id="rn" maxlength="120" value="${esc(t.title)}" data-autofocus>
      <div class="acts"><button class="btn" data-ok>Save</button><button class="btn ghost" data-cancel>Cancel</button></div>`,
    onMount(el, m) {
      const inp = $('#rn', el);
      const ok = () => { t.title = inp.value.trim() || t.title; save(); m.close(); renderHome(); };
      $('[data-ok]', el).onclick = ok;
      $('[data-cancel]', el).onclick = () => m.close();
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
      setTimeout(() => inp.select(), 0);
    },
  });
}
function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gap-memorizer-backup-${dayKey()}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('Backup downloaded ✓');
}
async function importData(f) {
  let d;
  try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
  if (!validData(d)) { toast('That file is not a valid Gap Memorizer backup'); return; }
  if (await confirmModal({ title: 'Replace your data?', text: `This backup has ${d.texts.length} text(s). Your current texts, XP and streak will be replaced.`, ok: 'Replace' })) {
    setData(normalize(migrate(d))); save(); applyTheme(); renderHome(); toast('Backup restored ✓');
  }
}
