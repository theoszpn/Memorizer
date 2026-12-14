/* Builds the mocked screens, once per theme, and wires up the few interactions. */

const icon = (d, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  prev: icon('<path d="M15 5l-7 7 7 7"/>'),
  mic: icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  settings: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>', 18),
  more: icon('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>'),
  check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14),
  lock: icon('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', 13),
};

/* A script in a small markup: {codes}word. Codes: c covered, q covered with a cue, h covered and hovered,
   k the follow-along caret before the word, s said, m missed, p prompted, n0–n9 Director's note score. */
let wordIndex = 0;
function words(src) {
  return src.trim().split(/\s+/).map(tok => {
    const [, codes = '', w] = tok.match(/^(?:\{([a-z0-9]+)\})?(.*)$/);
    const [, pre, core, post] = w.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
    const i = wordIndex++;
    const cls = ['w'];
    let attrs = '';
    if (/[cqh]/.test(codes)) {
      cls.push('cov', 'enter');
      if (codes.includes('q')) cls.push('cue');
      if (codes.includes('h')) cls.push('hover');
      attrs = ` role="button" tabindex="0" data-cue="${core[0]}" aria-label="Covered word, press ${codes.includes('q') ? 'to reveal' : 'for a cue'}"`;
    }
    if (codes.includes('s')) cls.push('said');
    if (codes.includes('m')) cls.push('missed');
    if (codes.includes('p')) cls.push('prompted');
    const note = codes.match(/n(\d)/);
    if (note) cls.push('note');
    const style = `--i:${i % 50}${note ? `;--s:${note[1] / 9}` : ''}`;
    const caret = codes.includes('k') ? '<span class="caret" aria-hidden="true"></span>' : '';
    return `${pre}${caret}<span class="${cls.join(' ')}" style="${style}"${attrs}>${core}</span>${post}`;
  }).join(' ');
}

const SCENE = `When I {s}first met {s}Sam, he was {s}sitting on the {s}roof of our {s}dorm with a {m}guitar he
  {p}couldn't {s}play, {s}singing to a {s}girl who {s}wasn't {s}there. {qk}Fifteen {c}years later, he {c}still
  {c}can't play the {c}guitar. But {h}tonight {c}the girl is {c}here, and {c}she said {c}yes. So {c}please raise
  {c}your {c}glasses to {c}Sam and {c}Lea, the {c}best {c}decision {c}either of {c}them ever {c}made.`;

function rehearsal() {
  const text = words(SCENE);
  const total = (text.match(/class="w/g) || []).length, covered = (text.match(/ cov /g) || []).length;
  const tab = (label, state) => `<button type="button" role="tab" class="${state}"${state === 'cur' ? ' aria-selected="true"' : ''}${state === 'locked' ? ' aria-disabled="true"' : ''}>${state === 'locked' ? I.lock : ''}${label}${state === 'done' ? I.check : ''}</button>`;
  return `<div class="screen rehearsal">
    <header class="nav">
      <button class="icon-btn" type="button" aria-label="Back to library">${I.close}</button>
      <span class="nav-title">Best man speech</span>
      <button class="icon-btn" type="button" aria-label="Settings">${I.settings}</button>
    </header>
    <div class="progress" role="progressbar" aria-label="Words covered" aria-valuenow="${Math.round(covered / total * 100)}" style="--p:${covered / total * 100}%"><i></i></div>
    <div class="r-body">
      <div class="r-head">
        <div aria-live="polite">
          <h1>Rehearsal 3</h1>
          <p class="r-sub">${covered} of ${total} words covered</p>
        </div>
        <span class="tag" title="Challenge mode">2 prompts left</span>
      </div>
      <p class="vstatus" role="status" data-vstatus><span class="level" aria-hidden="true"><i></i><i></i><i></i></span><span>Listening in English</span></p>
      <nav class="segmented" role="tablist" aria-label="Running order">
        ${tab('Scene 1', 'done')}${tab('Scene 2', 'done')}${tab('Run 1–2', 'done')}${tab('Scene 3', 'cur')}${tab('Run 1–3', 'locked')}${tab('Scene 4', 'locked')}
      </nav>
      <article class="script"><p>${text}</p></article>
    </div>
    <footer class="bar">
      <button class="btn square prev" type="button" aria-label="Previous rehearsal">${I.prev}<span class="prev-label">Previous</span></button>
      <button class="btn primary grow" type="button">Next rehearsal</button>
      <button class="btn square mic" type="button" aria-pressed="true" aria-label="Microphone" data-mic>${I.mic}</button>
    </footer>
  </div>`;
}

const ring = p => p >= 100
  ? `<svg class="ring" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="Fully covered">
      <circle cx="16" cy="16" r="14" class="full"/><path d="M10 16.5l4 4 8-8.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  : `<svg class="ring" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="${p}% covered">
      <circle cx="16" cy="16" r="13" class="track"/>
      <circle cx="16" cy="16" r="13" class="arc" pathLength="100" stroke-dasharray="${p} 100" transform="rotate(-90 16 16)"/></svg>`;

const SCRIPTS = [
  { title: 'Best man speech', words: 412, lang: 'EN', p: 64, when: 'rehearsed today', weak: 3 },
  { title: 'Discours de fin d’année', words: 286, lang: 'FR', p: 100, when: 'rehearsed yesterday', ready: true },
  { title: 'Pitch to the board', words: 640, lang: 'EN', p: 12, when: 'rehearsed 4 days ago' },
];

function library() {
  const rows = SCRIPTS.map(s => `
    <li class="row" tabindex="0" aria-label="Open ${s.title}">
      ${ring(s.p)}
      <div>
        <h3>${s.title}</h3>
        <p class="meta" style="margin-bottom:0">${s.words} words, ${s.when}</p>
        <div class="tags">
          <span class="tag" title="Language">${s.lang}</span>
          ${s.ready ? `<span class="tag green">${I.check}Show-ready</span>` : ''}
          ${s.weak ? `<span class="tag red">${s.weak} weak spots</span>` : ''}
        </div>
      </div>
      <button class="icon-btn more" type="button" aria-label="Rename or delete">${I.more}</button>
    </li>`).join('');
  return `<div class="screen library">
    <header class="lib-head">
      <h1>Scripts</h1>
      <button class="btn primary" type="button">${I.plus}New script</button>
    </header>
    <p class="lib-stats"><span><b>4-day</b> streak</span><span><b>265</b> applause</span></p>
    <ul class="group">${rows}</ul>
    <div class="lib-foot">
      <button class="btn plain" type="button">Export backup</button>
      <button class="btn plain" type="button">Import backup</button>
    </div>
  </div>`;
}

function states() {
  const row = (name, sample, note) => `<li class="state"><div><h3>${name}</h3><p>${note}</p></div><div class="sample script">${sample}</div></li>`;
  return `<div class="screen states"><ul class="group">
    ${row('Covered', words('{c}guitar'), 'A soft bar, as wide as the word.')}
    ${row('Hover or focus', words('{h}guitar'), 'The bar darkens. Click or press Enter.')}
    ${row('Newly covered', words('{c}raise {c}your {c}glasses'), 'Bars grow in, one after another. Try “Replay” above.')}
    ${row('Cue', words('{q}guitar'), 'The first letter, on the bar.')}
    ${row('Prompted', words('{p}guitar'), 'Revealed, on yellow with a dotted underline.')}
    ${row('Said (voice)', words('{s}guitar'), 'Green with a thin underline.')}
    ${row('Missed (voice)', words('{m}guitar'), 'On red with a wavy underline.')}
    ${row('Next word (voice)', words('{ck}guitar'), 'A green text caret where the reader should go on.')}
    ${row('Director’s notes', words('{n0}first {n3}met {n6}Sam {n9}dorm'), 'From yellow to red as a word gives more trouble.')}
    <li class="state buttons"><div><h3>Buttons</h3></div><div class="sample btns">
      <button class="btn primary" type="button">Next rehearsal</button>
      <button class="btn" type="button">Previous</button>
      <button class="btn danger" type="button">Delete</button>
      <button class="btn" type="button" disabled>Disabled</button>
    </div></li>
  </ul></div>`;
}

/* App icon: three lines of a script, one word covered */
function appIcon(size) {
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="App icon">
    <rect width="100" height="100" rx="23" fill="#2F7A55"/>
    <g fill="#FFFFFF"><rect x="21" y="30" width="58" height="7" rx="3.5"/><rect x="21" y="46.5" width="20" height="7" rx="3.5"/>
      <rect x="21" y="63" width="42" height="7" rx="3.5"/></g>
    <rect x="46" y="45" width="33" height="10" rx="3" fill="#9FD3B6"/>
  </svg>`;
}
function icons() {
  return `<div class="screen icons">${[120, 64, 40].map(s => `<figure>${appIcon(s)}<figcaption>${s} px</figcaption></figure>`).join('')}</div>`;
}

const BUILD = { rehearsal, library, states, icon: icons };
for (const pair of document.querySelectorAll('[data-screen]')) {
  const build = BUILD[pair.dataset.screen];
  pair.innerHTML = ['light', 'dark'].map(theme => {
    wordIndex = 0;
    return `<div><p class="cap">${theme === 'light' ? 'Light' : 'Dark'}</p><div class="frame" data-theme="${theme}">${build()}</div></div>`;
  }).join('');
}

/* ---------- Interactions */
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// A covered word: first press shows the cue, second press reveals the word (prompted)
function press(w) {
  w.classList.remove('enter', 'hover');
  if (!w.classList.contains('cue')) {
    w.classList.add('cue');
    w.setAttribute('aria-label', 'Covered word, press to reveal');
    return;
  }
  w.classList.add('reveal');
  setTimeout(() => {
    w.classList.remove('cov', 'cue', 'reveal');
    w.classList.add('prompted');
    w.removeAttribute('role'); w.removeAttribute('tabindex'); w.removeAttribute('aria-label');
  }, reduced.matches ? 0 : 180);
}

document.addEventListener('click', e => {
  const w = e.target.closest('.w.cov');
  if (w) return press(w);
  const mic = e.target.closest('[data-mic]');
  if (mic) {
    const on = mic.getAttribute('aria-pressed') !== 'true';
    mic.setAttribute('aria-pressed', on);
    const status = mic.closest('.screen').querySelector('[data-vstatus]');
    status.lastElementChild.textContent = on ? 'Listening in English' : 'Mic off';
    status.classList.toggle('off', !on);
    return;
  }
  if (e.target.closest('[data-replay]')) {
    for (const el of document.querySelectorAll('.w.cov')) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
    return;
  }
  const opt = e.target.closest('[data-opt]');
  if (opt) {
    const [key, value] = opt.dataset.opt.split(':');
    document.body.dataset[key] = value;
    for (const b of document.querySelectorAll(`[data-opt^="${key}:"]`)) b.setAttribute('aria-pressed', b === opt);
  }
});
document.addEventListener('keydown', e => {
  const w = e.target.closest?.('.w.cov');
  if (w && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); press(w); }
});
