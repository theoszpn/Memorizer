# Gap Memorizer v2 — Project Specification

> **What to build:** a single, self-contained `index.html` file (HTML + CSS + vanilla JavaScript) that helps the user memorize a text word for word, with a playful, game-like UI **inspired by Duolingo**.
> **Who it's for:** people who have to learn by heart a text they **did not write themselves**, typically an AI-generated script for an oral presentation. Because the words aren't the user's own, they don't stick naturally, so the app has to make repetition easy, motivating and fun.

---

## 1. The core loop

1. The user pastes the text to memorize.
2. They read it out loud in full.
3. They click **Next level**. A batch of random words gets hidden.
4. They read the text out loud again, recalling the hidden words from memory. They can tap a hidden word to peek at it.
5. They repeat until every word is hidden and they can recite the whole text from memory.

There is **no speech recognition and no answer checking**. The user is honest with themselves. The app manages hiding, revealing and progress tracking, and makes the process feel rewarding.

---

## 2. Technical requirements

- **One file: `index.html`.** No build step, no npm, no framework. It must open by double-clicking.
- **Vanilla JavaScript**, well organized (separate state/logic, rendering and event handling) and **commented**. The author is a student learning to run software projects with Claude Code and will read the code.
- **Works offline.** The only allowed external resource is a Google Fonts stylesheet for the rounded font (see section 8). It must fall back gracefully to a system font when offline.
- **No image files.** The mascot, icons and illustrations are inline SVG. Sound effects are synthesized with the Web Audio API (no audio files).
- **Persistence in `localStorage`**, with every read/write wrapped in try/catch so the app still works if storage is unavailable.
- **Browsers:** current Chrome, Edge, Firefox and Safari on desktop. The layout must also work well on a phone (responsive, touch-friendly targets of at least 44px).
- **Performance:** smooth with texts up to ~3,000 words. Toggle CSS classes on existing word elements rather than re-rendering the whole text on every action.

---

## 3. Definitions

- **Word (token):** a whitespace-separated chunk of the text. Line breaks and paragraph breaks are preserved visually.
- **Punctuation:** leading and trailing punctuation stays visible when a word is hidden. Only the word's core is hidden. Example: `"Hello,"` becomes `"[pill],"`. Apostrophes and hyphens inside a word (`don't`, `well-known`) belong to the word.
- **N:** total number of words in the text (or in the current section, see chunk mode in 5.7).
- **Level:** an integer starting at **0** (full text, nothing hidden).
- **Hidden set:** word indexes hidden at the current level. It is **cumulative**: once hidden, a word stays hidden at all higher levels.
- **Peeked set:** hidden words the user has tapped to reveal during the current level.
- **Step `p`:** percentage of the **original total N** hidden at each new level (slider value).

---

## 4. Screens and navigation

The app has four screens. Transitions between them slide or fade (about 250ms).

### 4.1 Home / Library
- A friendly header with the mascot (see 8.4), the user's **streak** (🔥 icon + number of days) and total **XP**.
- A **"New text"** button (big, primary).
- A list of **saved texts** as cards. Each card shows the title, word count, a progress ring (best level reached ÷ max level), "Mastered" badge if completed, and last practiced date. Cards can be opened, renamed and deleted (with confirmation).
- Empty state: the mascot with a short line such as "Paste your first script to start learning!"

### 4.2 Editor (new or edit text)
- Title field (defaults to the first few words of the text).
- Large textarea with placeholder "Paste the text you want to learn by heart…"
- Live word count and an estimate of the speaking time (assume ~130 words per minute; make it a constant).
- Settings for this text (see 5.2 and 5.7): step `p` slider, hiding style, chunk mode on/off.
- **"Start learning"** primary button, disabled when there are no words.
- Editing a text that already has progress resets its progress. Warn the user before saving.

### 4.3 Practice screen
The main screen. Layout from top to bottom:
1. **Top bar:** close (✕) button back to the library, a chunky **progress bar** (share of words hidden), and the **hearts** counter when challenge mode is on (see 5.5).
2. **Level badge:** "Level 3" in a pill, plus "120 / 200 words hidden".
3. **Text card:** the rendered text with hidden words as pills.
4. **Bottom action bar** (sticky): **Previous level** (secondary button), **Next level** (big primary button), and a small settings/gear button that opens a sheet with the step slider, hiding style, sound toggle and "Restart from level 0".

### 4.4 Level-complete and mastery screens
- After the user clicks **Next level**, before the new words are hidden, show a short **level-complete** moment (see 5.4): a quick self-rating and the XP earned, then the new level animates in. It must be fast (one click to continue, or the Enter key) so it never slows practice down.
- When every word is hidden and the user completes that final level, show a **mastery screen**: the mascot celebrating, confetti, total time spent, number of levels, total peeks, XP earned, and buttons "Back to library" and "Practice again".

---

## 5. Features

### 5.1 Next level
1. Compute `k = round(N × p / 100)`, minimum 1.
2. Pick `k` words among those **not** in the hidden set, following the active **hiding style** (5.2).
3. Add them to the hidden set, increment the level, clear the peeked set (peeked words get hidden again, with animation).
4. If fewer than `k` visible words remain, hide them all.
5. When all words are hidden, the button turns into **"Final recital"**. Clicking it after the user has recited the fully hidden text triggers the mastery screen.

### 5.2 Hiding styles
A setting per text, with **Random** as the default:
- **Random:** uniformly random among visible words.
- **Small words last:** hide content words first (nouns, verbs, numbers: in practice, words of 4+ letters) and short words (`the`, `a`, `of`, `le`, `de`…) last. This gives an easier start.
- **Key words first:** the opposite of the previous style, for a harder start. The user is forced to recall the meaningful words straight away.

(Keep the implementation simple: a word-length heuristic plus a small stop-word list in English and French.)

### 5.3 Peeking at hidden words
- Tapping or clicking a hidden word reveals it with a pop animation. It stays visible until the next level.
- **Optional two-step hint** (setting, on by default): the first tap shows only the **first letter** (e.g. `p_____`), the second tap reveals the full word. First-letter hints are a proven recall aid and cost less than a full peek.
- Every full peek increases the **peek counter** for this level. A first-letter hint counts as half a peek.
- Peeked words are shown in a distinct "revealed" style (e.g. orange text with a light orange background) so the user sees what they struggled with.
- Keyboard accessible: hidden words are focusable, Enter/Space triggers the hint or reveal.

### 5.4 Self-rating and adaptive difficulty
On the level-complete moment, ask **"How did that round go?"** with three big buttons:
- 😌 **Easy:** the next step is increased by 5 percentage points (max 50%).
- 🙂 **Good:** the step stays the same.
- 😅 **Hard:** the step is decreased by 5 points (min 5%), and the user is offered "Repeat this level", which keeps the current hidden set and only clears peeks.

Show a small suggestion based on peeks, e.g. if the user peeked more than 20% of hidden words: "Lots of peeks: maybe pick Hard?" The user always has the final say. A setting can turn adaptive difficulty off (fixed step).

### 5.5 Challenge mode with hearts (optional)
- Off by default. Toggle per session.
- The user starts each level with **3 hearts**. Each full peek costs one heart (first-letter hints cost nothing).
- At 0 hearts, a friendly modal: "Out of hearts! Repeat this level or go back one?" with both options.
- Purely motivational. It never deletes progress.

### 5.6 Previous level
- Goes back to the exact hidden set of the previous level (keep a **history stack** of snapshots).
- Clears the peeked set. Disabled at level 0.
- Clicking Next level afterwards picks a **fresh random** selection.

### 5.7 Chunk mode (learn paragraph by paragraph)
Long scripts are easier to learn in pieces, and this suits AI-generated text that the user hasn't internalized yet.
- When on, the text is split into **sections** (by paragraph, i.e. blank lines; sections shorter than ~25 words are merged with the next one).
- The practice screen shows a **section path**: a horizontal (or vertical on mobile) row of circular nodes, one per section, in the style of a lesson path. Nodes are locked, current, or completed (with a check mark).
- The user masters section 1, then section 2, and then a **"Chain" step** practices sections 1–2 together, then sections 1–3, and so on, until the whole text is practiced at once.
- Each section and each chain step has its own level and hidden set. N in the formula refers to the number of words in the current section or chain.
- The user can tap any unlocked node to jump to it.

### 5.8 Final recital mode
Available from the mastery screen and from the gear menu once the text has been mastered at least once:
- Every word is hidden.
- The user recites out loud and presses **Space** (or taps a large "Next word" button) to reveal the text **word by word, in order**, checking themselves as they go. Tapping a specific word still reveals it out of order.
- A timer runs, and at the end the recital time is compared with the estimated speaking time.

### 5.9 Gamification
- **XP:** +10 XP per level completed, +5 bonus for a level with zero peeks, +50 for mastering a text, +20 for a final recital. Show "+15 XP" as a floating animation.
- **Daily streak:** a day counts if at least one level was completed. Show the streak on the home screen with a flame icon. If the user practiced yesterday but not yet today, show a gentle nudge: "Keep your streak alive!"
- **Combo:** consecutive levels completed without any peek show a small "Combo ×3" badge.
- Keep it light and encouraging. No punishing messages, no notifications.

### 5.10 Sound and feedback
- Short synthesized sound effects (Web Audio API) for: word reveal (soft pop), level complete (happy chime), hearts lost (low blip), mastery (little fanfare).
- A sound toggle in settings, **off by default** (the user is reading aloud and may be in a quiet place). Remember the choice.

### 5.11 Keyboard shortcuts
- `→` or `Enter`: Next level / continue
- `←`: Previous level
- `Space`: next word in final recital mode
- `H`: first-letter hint on the first hidden word that hasn't been hinted yet (in reading order)
- `Esc`: close modals or sheets
- Shortcuts are disabled while typing in a text field. Show a small "?" button listing them.

### 5.12 Persistence and backup
- Save everything in `localStorage`: library of texts, per-text settings and progress (level, hidden set, history, chunk progress), XP, streak, sound preference, theme.
- Restore the exact session on reload.
- **Export / Import** a JSON backup of all data from the home screen (download a file; import with a file picker and validation). This matters because `localStorage` can be cleared.

---

## 6. Hidden-word visuals

- A hidden word is a **rounded pill** with roughly the same width as the original word, so the user keeps a length cue.
- Pills use a light neutral fill with a slightly darker bottom border, so they look like small tiles (matching the chunky style in section 8).
- Hover: the pill lifts slightly (translateY −1px, stronger shadow) with a pointer cursor.
- Newly hidden words at the current level get a brief highlight (a soft pulse) so the user sees what changed.

---

## 7. Animations

All short (150–400ms), springy, and **disabled under `prefers-reduced-motion`**.
- Words hiding: a quick squash into the pill, with a small **stagger** (a few ms between words) so it ripples across the text.
- Reveal: the pill flips or pops open into the word.
- Buttons: press-down effect (see 8.3).
- Progress bar: fills smoothly, with a shine sweep when it grows.
- Level badge: bounces when the number changes.
- XP gain: "+10 XP" floats up and fades.
- Level complete: mascot hop; mastery: confetti (a light canvas or CSS implementation, no library).
- Screen transitions: slide or fade.

---

## 8. Visual design: Duolingo-inspired

The goal is the **feel** of Duolingo: bright, friendly, rounded, chunky and rewarding. **Do not copy Duolingo's brand**: no Duolingo name, logo, owl mascot or proprietary fonts. Create an original identity in that spirit. Use the **frontend-design skill** if available.

### 8.1 Palette (CSS custom properties)
Define all colors as tokens on `:root`, with a dark theme (follow `prefers-color-scheme`, plus a manual toggle). Suggested light theme:
- Primary (actions, progress): a vivid fresh green, e.g. `#4CC92A`, with a darker shade for the button's bottom edge, e.g. `#3A9E1F`.
- Secondary (info, links): a bright sky blue, e.g. `#1CB0F6`.
- Revealed / warning: a warm orange, e.g. `#FF9F1A`.
- Hearts / danger: a coral red, e.g. `#FF4B4B`.
- XP / streak: a golden yellow, e.g. `#FFC800`.
- Background white or very light grey, text dark slate grey (not pure black), borders light grey `#E5E5E5`.

Feel free to adjust, but keep it bright, high-contrast and accessible (WCAG AA for text).

### 8.2 Typography
- A **rounded, bold** sans-serif: **Nunito** from Google Fonts (weights 600, 700, 800), falling back to `ui-rounded, "SF Pro Rounded", system-ui, sans-serif`.
- Headings and buttons: extra bold, slightly uppercase or with letter spacing for buttons.
- The **practice text** must above all be easy to read aloud: around 22–24px, line height ~1.8, max line width ~65–70 characters, weight 600.

### 8.3 Buttons and cards
- **Chunky 3D buttons:** large rounded corners (~16px), solid fill, and a **thick bottom border or box-shadow in a darker shade** (about 4px). On press, the button moves down 4px and the shadow disappears, as if physically pressed. Disabled buttons are flat grey.
- **Cards:** white, rounded corners (~16–20px), 2px light grey border with a slightly thicker bottom border, no heavy drop shadows.
- Generous spacing, big touch targets, emoji or simple SVG icons.

### 8.4 Mascot
- An **original mascot**: a small, round, friendly **elephant** (fitting for memory: "an elephant never forgets"), drawn as a simple inline SVG with flat colors and big eyes. Give it a name (e.g. "Memo").
- It appears on the home screen, empty states, level-complete moments (small hop), out-of-hearts modal (sheepish face) and mastery screen (celebrating). 2–3 simple expressions are enough (happy, cheering, oops), made by changing the eyes or mouth.
- Short encouraging lines rotate randomly: "You've got this!", "Read it out loud!", "Almost there!", "No peeking… unless you need to 😉".

---

## 9. Accessibility

- Visible focus rings on every interactive element.
- `aria-label` on hidden words ("Hidden word, press to reveal") and `aria-live` on the level and progress indicators.
- Color is never the only signal (revealed words also differ in style; hearts have a number).
- Full keyboard operation.

---

## 10. Out of scope

- Speech recognition or any answer checking.
- Accounts, cloud sync, sharing.
- AI features or any API calls.
- Push notifications.

---

## 11. Acceptance criteria

1. `index.html` opens by double-click, works offline (with font fallback) and logs no console errors.
2. Texts can be created, edited, renamed, deleted and are kept after reload; the library shows progress per text.
3. Next level hides `round(N × p%)` new words (min 1) following the chosen hiding style; hidden words stay hidden; punctuation and line breaks are preserved.
4. Peeking works with the two-step hint, peeks are counted, and peeked words are re-hidden at the next level.
5. Previous level restores the exact previous hidden set and is disabled at level 0.
6. Self-rating adjusts the step when adaptive difficulty is on, and "Repeat this level" works.
7. Challenge mode hearts work as described and never delete progress.
8. Chunk mode splits the text into sections, shows the section path, and chains sections up to the full text.
9. Final recital mode reveals words in order with Space and shows the timer.
10. XP, streak and combo update correctly and persist.
11. Export produces a JSON file; import restores it after validation.
12. The UI is clearly playful and Duolingo-like (chunky 3D buttons, rounded type, bright palette, original elephant mascot), in light and dark themes, without using any Duolingo branding.
13. Animations are smooth and disabled under `prefers-reduced-motion`; sound is off by default.
14. Works on a phone-width screen and with a 3,000-word text without noticeable lag.

---

## 12. How to work (notes for Claude Code)

The author is learning to run software projects with Claude Code, so:

1. **Plan first.** Read this whole spec, then propose a short implementation plan and flag any ambiguity or anything you would change before writing code.
2. **Build in milestones** and pause after each one so the author can test in the browser:
   - **M1: Core loop.** Editor, tokenizing, practice screen, Next/Previous level, peeking with hints, step slider, level display. Plain styling is fine.
   - **M2: Duolingo-style UI.** Palette, typography, chunky buttons, cards, hidden-word pills, mascot, animations, dark mode, responsive layout.
   - **M3: Game layer.** Self-rating and adaptive difficulty, level-complete and mastery screens, XP, streak, combo, challenge mode, sounds.
   - **M4: Library and advanced modes.** Multiple saved texts, chunk mode with section path, final recital mode, export/import, keyboard shortcuts.
   - **M5: Polish.** Accessibility, edge cases, performance test with a long text, run through the acceptance criteria in section 11 and report what passes.
3. **Keep the code readable**, with comments on non-obvious logic, and explain key decisions briefly as you go (e.g. how the history stack and chunk progress are stored).
4. **Test it yourself** in a browser where possible (for example with Playwright) before handing a milestone back.
