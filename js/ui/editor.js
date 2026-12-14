/* Editor screen: create or edit a script and its settings. */

import { WPM, DEFAULT_SETTINGS, STYLE_OPTS, LANGS, LANG_OPTS } from '../config.js';
import { uid, fmtDur } from '../helpers.js';
import { save, data, getText } from '../store.js';
import { ui, persistSession } from '../session.js';
import { tokenize, countWords, detectLang } from '../text.js';
import { buildProgress, hasProgress } from '../levels.js';
import { $, app, esc, confirmModal } from './common.js';
import { sliderHTML, bindSlider, segHTML, bindSeg, toggleHTML } from './controls.js';
import { icon } from './icons.js';
import { renderHome } from './library.js';
import { openPractice } from './rehearsal.js';

export function renderEditor(id) {
  const t = id ? getText(id) : null;
  ui.screen = 'editor'; ui.textId = null; persistSession();
  const s = { ...(t ? t.settings : DEFAULT_SETTINGS) };
  let lang = t ? t.lang : 'auto';
  // Auto shows its guess under the label (Auto, then "English" in small), updated as the text changes
  const langOpts = LANG_OPTS.map(([v, l]) => (v === 'auto' ? [v, l, LANGS[detectLang(tokenize(t ? t.content : ''))]] : [v, l]));
  app.innerHTML = `<div class="screen editor">
    <div class="topbar"><button class="icon-btn" data-back aria-label="Back to library" title="Back to library">${icon('close')}</button>
      <h1 class="ptitle">${t ? 'Edit script' : 'New script'}</h1><span></span></div>
    <div class="group">
      <div class="item"><label class="lbl" for="ttl">Title</label>
        <input class="field" id="ttl" maxlength="120" placeholder="e.g. My presentation" value="${t ? esc(t.title) : ''}"></div>
      <div class="item"><label class="lbl" for="txtarea">Script</label>
        <textarea class="field" id="txtarea" placeholder="Paste the text you want to learn by heart…">${t ? esc(t.content) : ''}</textarea>
        <div class="counter"><span id="wc"></span><span id="st"></span></div></div>
    </div>
    <h2 class="group-title">Rehearsals</h2>
    <div class="group">
      <div class="item">${sliderHTML(s.step)}</div>
      <div class="item"><span class="lbl">Which words to cover</span>${segHTML('style', STYLE_OPTS, s.style)}</div>
      <div class="item">${toggleHTML('chunk', 'Scenes mode', 'Learn the script scene by scene (split at blank lines), then run the scenes together. Best for long scripts.', s.chunk)}</div>
    </div>
    <h2 class="group-title">Voice practice</h2>
    <div class="group">
      <div class="item"><span class="lbl">Language of the script</span>${segHTML('lang', langOpts, lang)}</div>
    </div>
  </div>
  <div class="actionbar"><div class="inner"><button class="btn lg grow" data-go>${t ? 'Save and rehearse' : 'Start rehearsing'}</button></div></div>`;

  const ta = $('#txtarea'), go = $('[data-go]');
  let n = 0;
  const updSlider = bindSlider(app, () => n, v => { s.step = v; });
  const autoGuess = $('[data-seg="lang"] [data-v="auto"] small');
  const upd = () => {
    n = countWords(ta.value);
    autoGuess.textContent = LANGS[detectLang(tokenize(ta.value))];
    $('#wc').textContent = `${n} word${n === 1 ? '' : 's'}`;
    $('#st').textContent = n ? `About ${fmtDur(n / WPM * 60000)} to say out loud` : '';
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
      if (reset && hasProgress(t) && !(await confirmModal({ title: 'Start over?', text: 'Changing the script or scenes mode restarts it from the read-through.', ok: 'Save and start over' }))) return;
      t.title = title; t.settings = { ...t.settings, ...s }; t.lang = lang;
      if (reset) { t.content = content; t.progress = t.progress ? buildProgress(t, tokenize(content), t.progress) : null; }
      save(); openPractice(t.id);
    } else {
      const nt = { id: uid(), title, content, lang, createdAt: Date.now(), lastPracticed: null, settings: s, progress: null };
      data.texts.push(nt); save(); openPractice(nt.id);
    }
  };
}
