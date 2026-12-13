/* Editor screen: create or edit a text and its settings. */

import { WPM, DEFAULT_SETTINGS, STYLE_OPTS, LANGS, LANG_OPTS } from '../config.js';
import { uid, fmtDur } from '../helpers.js';
import { save, data, getText } from '../store.js';
import { ui, persistSession } from '../session.js';
import { tokenize, countWords, detectLang } from '../text.js';
import { buildProgress, hasProgress } from '../levels.js';
import { $, app, esc, confirmModal } from './common.js';
import { sliderHTML, bindSlider, segHTML, bindSeg, toggleHTML } from './controls.js';
import { renderHome } from './library.js';
import { openPractice } from './rehearsal.js';

export function renderEditor(id) {
  const t = id ? getText(id) : null;
  ui.screen = 'editor'; ui.textId = null; persistSession();
  const s = { ...(t ? t.settings : DEFAULT_SETTINGS) };
  let lang = t ? t.lang : 'auto';
  // Auto shows its guess under the label ("Auto · English"), updated as the text changes
  const langOpts = LANG_OPTS.map(([v, l]) => (v === 'auto' ? [v, l, LANGS[detectLang(tokenize(t ? t.content : ''))]] : [v, l]));
  app.innerHTML = `<div class="screen editor">
    <div class="topbar"><button class="icon-btn" data-back aria-label="Back to library">✕</button><h1>${t ? 'Edit text' : 'New text'}</h1></div>
    <div class="card">
      <label class="lbl" for="ttl">Title</label>
      <input class="field" id="ttl" maxlength="120" placeholder="e.g. My presentation script" value="${t ? esc(t.title) : ''}">
      <div style="height:14px"></div>
      <label class="lbl" for="txtarea">Text</label>
      <textarea class="field" id="txtarea" placeholder="Paste the text you want to learn by heart…">${t ? esc(t.content) : ''}</textarea>
      <div class="counter"><span id="wc"></span><span id="st"></span></div>
    </div>
    <div class="card">
      <div class="group">${sliderHTML(s.step)}</div>
      <div class="group"><span class="lbl">Hiding style</span>${segHTML('style', STYLE_OPTS, s.style)}</div>
      <div class="group">${toggleHTML('chunk', 'Chunk mode', 'Learn paragraph by paragraph, then link them together. Best for long scripts.', s.chunk)}</div>
      <div class="group"><span class="lbl">Language <small class="muted">(for voice practice)</small></span>${segHTML('lang', langOpts, lang)}</div>
    </div>
  </div>
  <div class="actionbar"><div class="inner"><button class="btn lg grow" data-go>Start learning</button></div></div>`;

  const ta = $('#txtarea'), go = $('[data-go]');
  let n = 0;
  const updSlider = bindSlider(app, () => n, v => { s.step = v; });
  const autoGuess = $('[data-seg="lang"] [data-v="auto"] small');
  const upd = () => {
    n = countWords(ta.value);
    autoGuess.textContent = LANGS[detectLang(tokenize(ta.value))];
    $('#wc').textContent = `${n} word${n === 1 ? '' : 's'}`;
    $('#st').textContent = n ? `≈ ${fmtDur(n / WPM * 60000)} to say out loud` : '';
    go.disabled = n === 0;
    updSlider();
  };
  ta.addEventListener('input', upd); upd();
  bindSeg(app, 'style', v => { s.style = v; });
  bindSeg(app, 'lang', v => { lang = v; });
  $('#chunk').onchange = e => { s.chunk = e.target.checked; };
  $('[data-back]').onclick = () => renderHome();
  if (!t) ta.focus();

  go.onclick = async () => {
    const content = ta.value.replace(/\s+$/, '');
    if (!countWords(content)) return;
    const autoTitle = content.split(/\s+/).slice(0, 5).join(' ') + (countWords(content) > 5 ? '…' : '');
    const title = $('#ttl').value.trim() || autoTitle;
    if (t) {
      const reset = content !== t.content || s.chunk !== t.settings.chunk;
      if (reset && hasProgress(t) && !(await confirmModal({ title: 'Reset progress?', text: 'Changing the text or chunk mode restarts this text from level 0.', ok: 'Save & reset' }))) return;
      t.title = title; t.settings = { ...t.settings, ...s }; t.lang = lang;
      if (reset) { t.content = content; t.progress = t.progress ? buildProgress(t, tokenize(content), t.progress) : null; }
      save(); openPractice(t.id);
    } else {
      const nt = { id: uid(), title, content, lang, createdAt: Date.now(), lastPracticed: null, settings: s, progress: null };
      data.texts.push(nt); save(); openPractice(nt.id);
    }
  };
}
