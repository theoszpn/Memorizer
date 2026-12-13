/* Text processing: splitting a text into words and into sections. (no DOM) */

import { MIN_SECTION_WORDS } from './config.js';

// Split text into words. Each word keeps:
//   before: whitespace / stray punctuation since the previous word (keeps line breaks)
//   lead/trail: punctuation glued to the word (always visible), core: the part that gets hidden
export function tokenize(content) {
  const words = [];
  let pending = '';
  for (const part of content.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) { pending += part; continue; }
    const m = part.match(/^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u);
    const [, lead, core, trail] = m;
    if (!core) { // pure punctuation like "—" or "...": attach to previous word if on the same line
      if (words.length && !/\n/.test(pending)) { words[words.length - 1].trail += pending + part; pending = ''; }
      else pending += part;
      continue;
    }
    words.push({ before: pending, lead, core, trail });
    pending = '';
  }
  return words;
}
export const countWords = content => tokenize(content).length;

// Chunk mode: split by blank lines, merging sections that are too short
export function computeSections(words) {
  const starts = [0];
  for (let i = 1; i < words.length; i++) if (/\n[^\S\n]*\n/.test(words[i].before)) starts.push(i);
  const merged = [];
  starts.forEach((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1] : words.length;
    const last = merged[merged.length - 1];
    if (last && last[1] - last[0] < MIN_SECTION_WORDS) last[1] = end;
    else merged.push([s, end]);
  });
  if (merged.length > 1) {
    const last = merged[merged.length - 1];
    if (last[1] - last[0] < MIN_SECTION_WORDS) { merged.pop(); merged[merged.length - 1][1] = last[1]; }
  }
  return merged;
}
