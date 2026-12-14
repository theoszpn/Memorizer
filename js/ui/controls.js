/* Form controls shared by the editor and the settings sheet. */

import { STEP_MIN, STEP_MAX } from '../config.js';
import { $ } from './common.js';

const stepLabel = (step, n) => {
  const k = Math.max(1, Math.round(n * step / 100));
  return `${step}%` + (n ? `, about ${k} word${k === 1 ? '' : 's'}` : '');
};
export function sliderHTML(step) {
  return `<label class="lbl" for="step">Words covered per rehearsal</label>
    <div class="slider-wrap"><input type="range" id="step" min="${STEP_MIN}" max="${STEP_MAX}" step="1" value="${step}"><output id="stepOut"></output></div>`;
}
export function bindSlider(root, getN, onChange) {
  const r = $('#step', root), out = $('#stepOut', root);
  const upd = () => {
    r.style.setProperty('--pct', ((r.value - STEP_MIN) / (STEP_MAX - STEP_MIN) * 100) + '%');
    out.textContent = stepLabel(+r.value, getN());
  };
  r.addEventListener('input', () => { upd(); onChange(+r.value); });
  upd();
  return upd;
}
export function segHTML(name, opts, val) {
  return `<div class="seg" role="group" data-seg="${name}">${opts.map(([v, l, sub]) =>
    `<button type="button" data-v="${v}" aria-pressed="${v === val}">${l}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
}
export function bindSeg(root, name, onChange) {
  const g = $(`[data-seg="${name}"]`, root);
  g.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    onChange(b.dataset.v);
  });
}
export function toggleHTML(id, label, desc, on) {
  return `<label class="toggle"><span class="tl"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</span>
    <input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span class="sw" aria-hidden="true"></span></label>`;
}
