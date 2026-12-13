/* Saved data: the data model, loading and saving in localStorage. (no DOM) */

import { DEFAULT_SETTINGS, DEFAULT_VOICE, LANGS } from './config.js';

const STORAGE_KEY = 'memorizer.v3';
// Keys used by older versions. Read once to bring old data over; never written or deleted.
const OLD_KEYS = ['gapMemorizer.v2'];

/* Data model
   data = {
     version, xp, streak:{count,lastDay}, session:{screen,textId},
     prefs: { sound, theme, voice:{ enabled, stallMs, cursor, privateMode, noticeSeen } },
     texts: [{ id, title, content, lang, createdAt, lastPracticed, settings:{...}, progress }]
   }
   lang = 'auto' | 'en-US' | 'fr-FR' (the language of the script, for voice practice)
   progress = { units:[unit], current, mastered, masteredCount, timeSpent, totalPeeks,
                levelsDone, xpEarned, chunk, wordCount }
   unit = one thing to practice: the full text, one section, or a "chain" of sections.
     { type, label, from, to,          // word index range [from, to)
       batches: [[i,i,..], ...],       // words hidden at each level -> the history stack.
                                       //   level = batches.length, hidden set = all batches
       peeked:[], hinted:[], peeks, hearts, done }
------------------------------------------------------------------------------ */
function defaultData() {
  return { version: 3, xp: 0, streak: { count: 0, lastDay: null }, prefs: { sound: false, theme: 'auto', voice: { ...DEFAULT_VOICE } }, session: {}, texts: [] };
}
export function validData(d) {
  return d && typeof d === 'object' && Array.isArray(d.texts) &&
    d.texts.every(t => t && typeof t.content === 'string' && typeof t.id === 'string');
}
export function normalize(d) {
  const base = defaultData();
  const out = { ...base, ...d };
  out.xp = Number(out.xp) || 0;
  out.streak = { ...base.streak, ...(d.streak || {}) };
  out.prefs = { ...base.prefs, ...(d.prefs || {}) };
  out.prefs.voice = { ...DEFAULT_VOICE, ...((d.prefs && d.prefs.voice) || {}) };
  out.session = d.session || {};
  out.texts = d.texts.map(t => ({ title: 'Untitled', createdAt: Date.now(), lastPracticed: null, progress: null,
    ...t, lang: LANGS[t.lang] ? t.lang : 'auto', settings: { ...DEFAULT_SETTINGS, ...(t.settings || {}) } }));
  return out;
}
// Bring data saved by an older version (or an old backup file) up to date.
// Each "if" upgrades one version, so very old data goes through every step in order.
export function migrate(d) {
  const out = { ...d };
  const v = Number(out.version) || 2;   // v2 was the first version with a saved format
  if (v < 3) {
    // v2 → v3: each text gets a language setting (guessed from the text until the user picks one).
    // Voice preferences are filled in by normalize(). Later milestones add their fields here.
    out.texts = (out.texts || []).map(t => ({ lang: 'auto', ...t }));
    out.version = 3;
  }
  return out;
}
// Load saved data: the current key first, then older keys. `storage` can be swapped for tests.
export function load(storage = localStorage) {
  for (const key of [STORAGE_KEY, ...OLD_KEYS]) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const d = JSON.parse(raw);
      if (validData(d)) return normalize(migrate(d));
    } catch (e) { /* storage unavailable or corrupted: try the next key */ }
  }
  return defaultData();
}
export function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } }

// The app's saved data. Other modules can read and change its contents (data.xp += 10),
// but only this module can replace the whole object: use setData() for that (e.g. after an import).
export let data = load();
export function setData(d) { data = d; }

export const getText = id => data.texts.find(t => t.id === id);
