/* Runtime state that is not saved: open screen, current text, its words, DOM references. */

import { save, data, getText } from './store.js';

// Runtime-only state (not saved)
export const ui = { screen: 'home', textId: null, words: null, dom: {}, els: [], combo: 0, recital: null };

export const curText = () => getText(ui.textId);
export const curUnit = () => { const p = curText().progress; return p.units[p.current]; };

export function persistSession() { data.session = { screen: ui.screen, textId: ui.textId }; save(); }
