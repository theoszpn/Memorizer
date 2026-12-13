/* Memo the elephant, drawn as inline SVG. */

// Memo the elephant (original mascot, inline SVG). Moods: happy, cheer, oops
export function mascot(mood = 'happy', size = 96, cls = '') {
  const ink = '#2B2B44';
  let eyes;
  if (mood === 'cheer') {
    eyes = `<path d="M38 55 Q46 44 54 55" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>
            <path d="M66 55 Q74 44 82 55" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`;
  } else {
    const r = mood === 'oops' ? 3.6 : 5, dy = mood === 'oops' ? 3 : 2;
    eyes = `<ellipse cx="46" cy="52" rx="8.5" ry="10" fill="#fff"/><ellipse cx="74" cy="52" rx="8.5" ry="10" fill="#fff"/>
            <circle cx="47.5" cy="${52 + dy}" r="${r}" fill="${ink}"/><circle cx="75.5" cy="${52 + dy}" r="${r}" fill="${ink}"/>
            <circle cx="49" cy="${50 + dy}" r="1.6" fill="#fff"/><circle cx="77" cy="${50 + dy}" r="1.6" fill="#fff"/>`;
  }
  const extra = mood === 'oops'
    ? `<path d="M94 26 Q99 35 94 39 Q89 35 94 26 Z" fill="#7FD0FF"/>`
    : mood === 'cheer'
      ? `<path d="M14 18 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="#FFC800"/><path d="M104 14 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#FFC800"/>`
      : '';
  return `<span class="mascot ${cls}" aria-hidden="true"><svg viewBox="0 0 120 120" width="${size}" height="${size}">
    <ellipse cx="60" cy="113" rx="30" ry="5" fill="rgba(0,0,0,.08)"/>
    <ellipse cx="24" cy="56" rx="23" ry="27" fill="var(--elephant-d)"/>
    <ellipse cx="96" cy="56" rx="23" ry="27" fill="var(--elephant-d)"/>
    <ellipse cx="26" cy="58" rx="14" ry="18" fill="var(--ear)"/>
    <ellipse cx="94" cy="58" rx="14" ry="18" fill="var(--ear)"/>
    <ellipse cx="60" cy="58" rx="33" ry="31" fill="var(--elephant)"/>
    <path d="M54 29 Q57 18 61 27 Q65 18 67 29" fill="none" stroke="var(--elephant-d)" stroke-width="4" stroke-linecap="round"/>
    <path d="M47 72 Q41 82 50 85" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    <path d="M73 72 Q79 82 70 85" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    <path d="M51 64 Q49 88 54 99 Q59 107 67 102 Q71 98 66 95 Q62 92 63 86 Q66 76 69 64 Z" fill="var(--elephant)"/>
    <path d="M53 79 Q59 82 66 78" fill="none" stroke="var(--elephant-d)" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M54 88 Q59 90 64 87" fill="none" stroke="var(--elephant-d)" stroke-width="2.5" stroke-linecap="round"/>
    <ellipse cx="35" cy="69" rx="6" ry="3.5" fill="var(--ear)" opacity=".85"/>
    <ellipse cx="85" cy="69" rx="6" ry="3.5" fill="var(--ear)" opacity=".85"/>
    ${eyes}${extra}
  </svg></span>`;
}
