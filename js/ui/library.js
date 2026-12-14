/* Home screen: the library of scripts, rename, export and import. */

import { DEFAULT_SETTINGS, SAMPLE, LANGS } from '../config.js';
import { uid, dayKey, yesterdayKey, ago } from '../helpers.js';
import { validData, migrate, normalize, save, data, setData, getText } from '../store.js';
import { ui, persistSession } from '../session.js';
import { tokenize, scriptLang } from '../text.js';
import { textPct } from '../levels.js';
import { shownStreak } from '../game.js';
import { $, app, esc, toast, applyTheme, THEME_ICON, openModal, confirmModal } from './common.js';
import { icon } from './icons.js';
import { renderEditor } from './editor.js';
import { openPractice } from './rehearsal.js';

// Progress ring: a thin green arc; a green disc with a check once the script is show-ready
function ringSVG(pct, done) {
  if (done) return `<svg class="ring" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
    <circle class="full" cx="16" cy="16" r="15"/><path d="M10 16.5l4 4 8-8.5" fill="none" stroke="var(--on-accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const r = 13, c = 2 * Math.PI * r;
  return `<svg class="ring" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
    <circle class="track" cx="16" cy="16" r="${r}"/>
    ${pct > 0 ? `<circle class="arc" cx="16" cy="16" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90 16 16)"/>` : ''}</svg>`;
}
export function renderHome() {
  ui.screen = 'home'; ui.textId = null; persistSession();
  const streak = shownStreak();
  const atRisk = data.streak.lastDay === yesterdayKey() && streak > 0;
  const rows = data.texts.slice().sort((a, b) => (b.lastPracticed || b.createdAt) - (a.lastPracticed || a.createdAt)).map(t => {
    const words = tokenize(t.content), pct = textPct(t);
    const showReady = !!(t.progress && t.progress.masteredCount);
    const lang = scriptLang(t, words);
    return `<div class="trow" data-open="${t.id}" tabindex="0" role="button"
        aria-label="${esc(t.title)}, ${Math.round(pct * 100)}% covered${showReady ? ', show-ready' : ''}">
      ${ringSVG(pct, !!(t.progress && t.progress.mastered))}
      <div><div class="ttl">${esc(t.title)}</div>
        <div class="sub">${words.length} words, ${ago(t.lastPracticed)}</div>
        <div class="tags"><span class="tag" title="${LANGS[lang]}${t.lang === 'auto' ? ' (guessed)' : ''}">${lang.slice(0, 2).toUpperCase()}</span>${showReady ? `<span class="tag green">${icon('check', 13)}Show-ready</span>` : ''}</div></div>
      <button class="icon-btn" data-more="${t.id}" aria-label="More for ${esc(t.title)}" title="More">${icon('more')}</button>
    </div>`;
  }).join('');
  const stats = [
    streak ? (atRisk ? `<span class="risk">Rehearse today to keep your <b>${streak}-day</b> streak</span>` : `<span><b>${streak}-day</b> rehearsal streak</span>`) : '',
    data.xp ? `<span><b>${data.xp}</b> applause</span>` : '',
  ].join('');
  app.innerHTML = `<div class="screen home">
    <header class="home-head">
      <h1>Scripts</h1>
      <div class="head-acts">
        <button class="icon-btn" data-theme aria-label="Theme: ${data.prefs.theme}. Change theme" title="Theme: ${data.prefs.theme}">${THEME_ICON[data.prefs.theme]}</button>
        <button class="btn sm" data-new>${icon('plus', 18)}New script</button>
      </div>
    </header>
    <div class="stats">${stats}</div>
    ${data.texts.length ? `<div class="group tlist">${rows}</div>` :
      `<div class="group empty"><p>Paste your first script to start rehearsing.<br>Coming from the old version? Use <b>Import backup</b> below.</p>
        <button class="btn secondary" data-sample>Try a sample script</button></div>`}
    <div class="backup">
      <button class="btn plain sm" data-export>${icon('download', 18)}Export backup</button>
      <button class="btn plain sm" data-import>${icon('upload', 18)}Import backup</button>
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
    const t = { id: uid(), title: SAMPLE.title, content: SAMPLE.content, lang: 'auto', createdAt: Date.now(), lastPracticed: null,
      settings: { ...DEFAULT_SETTINGS, chunk: true }, progress: null };
    data.texts.push(t); save(); openPractice(t.id);
  };
  app.querySelector('[data-export]').onclick = exportData;
  const file = app.querySelector('[data-file]');
  app.querySelector('[data-import]').onclick = () => file.click();
  file.onchange = () => { if (file.files[0]) importData(file.files[0]); file.value = ''; };

  app.querySelectorAll('.trow').forEach(row => {
    const id = row.dataset.open;
    row.addEventListener('click', e => { if (!e.target.closest('button')) openPractice(id); });
    row.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); openPractice(id); } });
  });
  app.querySelectorAll('[data-more]').forEach(b => b.onclick = () => scriptMenu(b.dataset.more));
}
// The "⋯" sheet of a script: edit, rename, delete
function scriptMenu(id) {
  const t = getText(id);
  openModal({
    html: `<h2 class="sheet-title">${esc(t.title)}</h2>
      <div class="acts menu">
        <button class="btn secondary" data-edit>${icon('edit')}Edit script</button>
        <button class="btn secondary" data-rename>${icon('rename')}Rename</button>
        <button class="btn danger" data-del>${icon('trash')}Delete</button>
      </div>
      <div class="acts"><button class="btn plain" data-cancel>Cancel</button></div>`,
    onMount(el, m) {
      $('[data-cancel]', el).onclick = () => m.close();
      $('[data-edit]', el).onclick = () => { m.close(); renderEditor(id); };
      $('[data-rename]', el).onclick = () => { m.close(); renameText(id); };
      $('[data-del]', el).onclick = async () => {
        m.close();
        if (await confirmModal({ title: 'Delete this script?', text: `“${esc(t.title)}” and its progress will be gone for good.`, ok: 'Delete' })) {
          data.texts = data.texts.filter(x => x.id !== t.id); save(); renderHome();
        }
      };
    },
  });
}
function renameText(id) {
  const t = getText(id);
  openModal({
    html: `<h2>Rename</h2><input class="field" id="rn" maxlength="120" value="${esc(t.title)}" data-autofocus>
      <div class="acts"><button class="btn" data-ok>Save</button><button class="btn secondary" data-cancel>Cancel</button></div>`,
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
  toast('Backup downloaded');
}
async function importData(f) {
  let d;
  try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
  if (!validData(d)) { toast('That file is not a Memorizer backup'); return; }
  if (await confirmModal({ title: 'Replace your data?', text: `This backup has ${d.texts.length} script${d.texts.length === 1 ? '' : 's'}. Your current scripts, applause and streak will be replaced.`, ok: 'Replace' })) {
    setData(normalize(migrate(d))); save(); applyTheme(); renderHome(); toast('Backup restored');
  }
}
