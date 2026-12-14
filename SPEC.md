# Memorizer v3 — Project Specification

> **What this is:** the next version of the app described in `SPEC-v2.md` ("Gap Memorizer v2", kept for history). The current `index.html` implements v2. v3 keeps every v2 feature unless this document changes it, and adds three things:
>
> 1. **Voice practice.** The user can turn on the microphone while reading aloud. The app follows along, uncovers the words they say correctly, prompts them when they're stuck, and remembers where they struggle.
> 2. **A real web app.** The single file becomes a small static website (several files, no server), hosted for free on GitHub Pages and installable on phone and laptop.
> 3. **Its own identity.** The Duolingo-inspired look is replaced by a calm, plain style in the spirit of Apple and Notion, with a quiet green accent (section 8).
>
> **Who it's for (unchanged):** people who have to learn by heart a text they did not write themselves, typically an AI-generated script for an oral presentation. Because the words aren't their own, they don't stick naturally, so the app has to make repetition easy, motivating and fun.

---

## 0. Changes from v2 at a glance

| Topic | v2 | v3 |
|---|---|---|
| Speech recognition | Out of scope | Optional voice practice (section 6) |
| Checking answers | Honour system only | Voice checks covered words; the user still has the final say |
| Delivery | One `index.html`, opened by double-click | Static web app in several files, served over HTTPS (section 2) |
| Hosting | None | GitHub Pages, installable as a PWA (section 7) |
| Look | Duolingo-inspired | Calm and plain, green accent (section 8) |
| Vocabulary | Levels, peeks, hearts, XP | Rehearsals, prompts, applause (section 3) |
| Struggle tracking | Peek counter per level | Per-word struggle memory, Director's notes, "Weak spots first" (6.9) |
| Language | Implicit (EN/FR stop words) | Per-script language setting, English or French (6.10) |
| Final recital | Unlocked after mastering once | "Performance", available any time from the gear (5.8) |

---

## 1. The core loop

1. The user pastes the script to learn.
2. **Read-through:** they read it out loud in full.
3. They click **Next rehearsal**. A batch of random words gets covered.
4. They read the script out loud again, recalling the covered words from memory. They can tap a covered word to get a **cue** (its first letter) or a **prompt** (the whole word).
   - **With the mic on**, the app follows along: covered words they say correctly uncover themselves, and when they're stuck the cue and then the prompt come on their own. At the end, a short report shows what went well and what didn't.
5. They repeat until every word is covered, then give the **Performance**: the whole script from memory.

Principles:

- **Voice is optional.** Everything works without a microphone (Firefox, a quiet library, mic refused). Without voice the app behaves like v2: the user is honest with themselves.
- **A coach, not an examiner.** Speech recognition makes mistakes. The app uses voice data to *suggest* (a rating, weak spots) and the user always has the final say. A recognition result never takes progress away.
- **Privacy.** The app never records or stores audio. Only word results (said, missed, …) are kept, in the user's browser.

---

## 2. Technical requirements and architecture

### 2.1 Constraints

- **Static web app.** HTML, CSS and vanilla JavaScript. **No backend, no database, no build step, no npm, no framework.** Everything, including speech recognition, runs in the browser.
- **ES modules** (`<script type="module">`), split by responsibility (2.2). Readable and **commented**: the author is a student learning to run software projects with Claude Code and will read the code.
- **Logic separate from the page.** Text processing, rehearsal logic, word matching and struggle stats are plain functions with no DOM access, so they can be unit tested (2.4).
- **Served over HTTP(S), never opened by double-click.** ES modules don't load from `file://`, and browsers only allow the microphone on secure pages (HTTPS, or `localhost` during development).
- **No external requests at runtime** apart from the browser's own speech service. The app uses the device's own fonts (8.4).
- **Images:** icons stay inline SVG. The only image files allowed are the app-install icons (PNG), generated from `tools/icon.html` (8.8).
- **Sound:** synthesized with the Web Audio API, no audio files.
- **Persistence:** `localStorage`, every read and write wrapped in try/catch (7.3).
- **Browsers:** current Chrome, Edge, Firefox and Safari, on desktop and phone. Voice targets **Chrome and Edge on desktop** first; Safari and Android Chrome are best effort; Firefox has no voice (6.12).
- **Performance:** smooth with scripts up to ~3,000 words, including with the mic on. Toggle CSS classes on existing word elements, never re-render the whole script, and process each recognition event in a few milliseconds.

### 2.2 File structure

```
index.html                page shell: <main id="app">, links the CSS, loads js/main.js as a module
manifest.webmanifest      install info (name, icons, colors)
sw.js                     service worker (must sit at the root to control the whole app)
css/
  tokens.css              colors, fonts, sizes for light and dark themes
  components.css          buttons, cards, chips, sheets, modals, covered words
  screens.css             library, editor, rehearsal, performance, curtain call
icons/                    app-install icons
js/
  main.js                 boot, keyboard shortcuts, practice timer
  pwa.js                  registers the service worker, "new version" toast
  config.js               constants: defaults, word lists, sample script        (no DOM)
  helpers.js              small helpers: ids, numbers, dates                    (no DOM)
  store.js                data model, load/save, migration                      (no DOM)
  session.js              runtime state that isn't saved (open screen, words…)
  text.js                 tokenizing, scenes, language detection                (no DOM)
  levels.js               units, hiding styles, choosing the next batch         (no DOM)
  game.js                 applause (XP) and streak
  stats.js                per-word struggle scores                              (no DOM)
  voice/
    engine.js             speech engine: wraps the Web Speech API
    match.js              word normalization and fuzzy matching                 (no DOM)
    follower.js           live follower and final alignment                     (no DOM)
    coach.js              connects engine + follower to the screens
  ui/
    common.js             DOM shortcuts, toasts, theme, modals
    controls.js           slider, segmented buttons, toggles
    effects.js            sounds, celebrations
    icons.js              line icons (inline SVG)
    library.js  editor.js  rehearsal.js  performance.js  curtain.js
tests/
  index.html              open in the browser: runs all unit tests, shows pass/fail
  harness.js              the tiny test runner
  *.test.js
tools/                    development helpers, e.g. icon.html to make the install icons
```

The exact split can change while building, but keep: logic modules with no DOM, one module per screen, and the voice code in its own folder. (M1 created everything above except `stats.js`, `icons.js` and `voice/`; M2 added `voice/`; M3 added `icons.js` and removed the mascot.)

### 2.3 Running it locally

Start a static server in the project folder and open the `localhost` address: VS Code's Live Server extension, `npx serve`, or `python -m http.server` (whichever is installed). Add a `.claude/launch.json` entry so Claude Code can start it too.

### 2.4 Tests

- `tests/index.html` runs unit tests in the browser with a tiny homemade assertion helper (no library) and shows a pass/fail list.
- Cover at least: tokenizing (punctuation, line breaks, apostrophes, hyphens), scene splitting, hiding styles, data migration, word normalization and matching, the live follower and the final alignment (cases listed in 6.5).
- End-to-end checks in a real browser (for example with Playwright) where possible. A real microphone can't be tested automatically: test the coach by feeding it fake engine events. `tests/voice-sim.html` loads the app with a pretend recognizer (`tests/fake-speech.js`) driven from the browser console.

---

## 3. Definitions and vocabulary

Internal code names may stay as in v2 (`level`, `peeked`, `xp`, …) to keep the migration simple. Only the **words the user sees** change:

| Concept | v2 name | v3 name (UI) |
|---|---|---|
| The text to learn | Text | Script |
| Level 0, nothing hidden | Level 0 | Read-through |
| Level n | Level n | Rehearsal n |
| Hidden word | Hidden word (pill) | Covered word (bar) |
| First-letter hint | Hint | Cue |
| Full reveal | Peek | Prompt |
| Challenge mode lives | 3 hearts | 3 prompts per rehearsal |
| Learning paragraph by paragraph | Chunk mode, sections, chains | Scenes mode, scenes, run-throughs |
| Path of sections | Lesson path | Running order |
| Final recital | Final recital | Performance |
| Mastery screen | Mastery | Curtain call |
| "Mastered" badge | Mastered | Show-ready |
| Points | XP | Applause 👏 |
| Streak | Streak 🔥 | Rehearsal streak |
| Combo | Combo ×3 | Clean run ×3 |

Definitions kept from v2:

- **Word (token):** a whitespace-separated chunk of the script. Line breaks and paragraph breaks are preserved visually.
- **Punctuation:** leading and trailing punctuation stays visible when a word is covered; only the word's core is covered (`"Hello,"` becomes `"[bar],"`). Apostrophes and hyphens inside a word (`don't`, `well-known`) belong to the word.
- **Unit:** what is being practiced right now: the whole script, one scene, or a run-through.
- **N:** number of words in the current unit.
- **Covered set:** words covered at the current rehearsal. Cumulative: once covered, a word stays covered at all later rehearsals.
- **Prompted set:** covered words revealed (cue or prompt) during the current rehearsal.
- **Step `p`:** percentage of N covered at each new rehearsal.

New definitions:

- **Said / said with cue / prompted / wrong / skipped / hesitated / not read:** what happened to a covered word during a rehearsal with the mic on (6.4).
- **Struggle score:** a number from 0 to 1 per word that tracks how much trouble it gives (6.9).

---

## 4. Screens

Transitions between screens slide or fade (~250ms), disabled under reduced motion.

### 4.1 Library (home)

- Header: the large title "Scripts", the **New script** button, the rehearsal streak and the applause total, and the theme button.
- Script cards: title, word count, language tag (EN / FR), progress ring, **Show-ready** badge, last rehearsed date, and "**3 weak spots**" when the script has any (6.9). Cards can be opened, renamed and deleted (with confirmation).
- Empty state: "Paste your first script to start rehearsing.", a sample script to try, plus "Coming from the old version? Import your backup." (7.3).
- Export / Import backup buttons.

### 4.2 Editor

- Title field (defaults to the first few words), large textarea ("Paste the script you want to learn by heart…"), live word count and speaking time (130 words per minute, a constant).
- **Language:** Auto (default), English, Français. Auto shows its guess ("Auto · English") (6.10).
- Settings for this script: step slider, hiding style (5.2), scenes mode on/off.
- **Start rehearsing** button, disabled when there are no words.
- Editing a script that has progress resets its progress **and its struggle memory** (word positions change). Warn before saving.

### 4.3 Rehearsal screen

Top to bottom:

1. **Top bar:** close (✕) back to the library, progress bar (share of words covered), prompts left when challenge mode is on.
2. **Rehearsal badge** ("Read-through" or "Rehearsal 3"), "120 / 200 words covered", and the **running order** in scenes mode (5.7). While the mic is on, a voice status line: "Listening…", "Reconnecting…", "Mic off".
3. **Script card.**
4. **Sticky action bar:** **Previous rehearsal**, **Next rehearsal** (primary), the **mic button** (6.6; hidden when voice isn't available), and the gear.

The gear opens a sheet with: step slider, hiding style, cues on/off, adaptive difficulty, challenge mode, sound, theme, **voice settings** (6.11), **Director's notes** toggle (6.9), **Give a performance** (5.8), and "Restart from the read-through".

### 4.4 Rehearsal complete

Shown after **Next rehearsal**, or automatically when the voice cursor reaches the last word: the voice report if the mic was used (6.7), the "How did that rehearsal go?" rating (5.4) and the applause earned. One click or Enter continues, so it never slows practice down.

### 4.5 Performance

See 5.8 and 6.8.

### 4.6 Curtain call (mastery)

When every word is covered and the user completes that last rehearsal: a green check, "You know it by heart", total time, number of rehearsals, total prompts, applause earned, and buttons "Back to library", "Rehearse again" and "Give the performance".

---

## 5. Features carried over from v2

Behaviour is unchanged unless stated; only the names are updated.

### 5.1 Next rehearsal

1. Compute `k = round(N × p / 100)`, minimum 1.
2. Pick `k` uncovered words following the hiding style (5.2).
3. Cover them, increment the rehearsal number, clear the prompted set (prompted words get covered again, with animation).
4. If fewer than `k` uncovered words remain, cover them all.
5. When everything is covered, the button becomes **"Final rehearsal"**. Completing it opens the curtain call.

### 5.2 Hiding styles

A setting per script, **Random** by default:

- **Random:** uniformly random among uncovered words.
- **Small words last:** cover content words (4+ letters) first and short words (`the`, `a`, `of`, `le`, `de`…) last, for an easier start.
- **Key words first:** the opposite, for a harder start.
- **Weak spots first (new):** cover the words with the highest struggle score first (6.9), random among equal scores, then random for the rest. Only offered once the script has struggle data.

Keep it simple: a word-length heuristic plus a small stop-word list per language.

### 5.3 Cues and prompts

- Tapping a covered word: the first tap gives the **cue** (first letter, e.g. `p…`), the second gives the **prompt** (the whole word). Cues can be turned off in the gear (then one tap prompts).
- A prompt counts 1 and a cue 0.5 in the rehearsal's prompt counter.
- Prompted words keep a distinct style until the next rehearsal (8.6).
- Keyboard: covered words are focusable; Enter or Space gives the cue, then the prompt.
- Every cue and prompt also updates the struggle memory (6.9), **with or without voice**.

### 5.4 Self-rating and adaptive difficulty

On the rehearsal-complete moment, ask **"How did that rehearsal go?"** with three big buttons:

- 😌 **Easy:** step +5 points (max 50%).
- 🙂 **Good:** step unchanged.
- 😅 **Hard:** step −5 points (min 5%), and offer "Repeat this rehearsal" (keeps the covered set, clears prompts).

A rating is **suggested**: from the voice report when the mic was used (6.7), otherwise from prompts (more than 20% of covered words prompted → suggest Hard). The user always has the final say. Adaptive difficulty can be turned off (fixed step).

### 5.5 Challenge mode

- Off by default, toggled per session.
- Each rehearsal starts with **3 prompts**. Each prompt (tapped or given by the coach) uses one; cues are free.
- At zero, a friendly sheet: "Out of prompts. Repeat this rehearsal, go back one, or keep going?"
- Purely motivational: never deletes progress.

### 5.6 Previous rehearsal

- Goes back to the exact covered set of the previous rehearsal (history stack of snapshots).
- Clears the prompted set. Disabled at the read-through.
- Next rehearsal afterwards picks a **fresh random** selection.

### 5.7 Scenes mode (was chunk mode)

- When on, the script is split into **scenes** by blank lines; scenes shorter than ~25 words are merged with the next one.
- Units in order: Scene 1, Scene 2, Run-through 1–2, Scene 3, Run-through 1–3, … ending with the whole script.
- Each unit has its own rehearsal number and covered set; N is the unit's word count.
- The **running order** shows the units as a segmented control ("Scene 1 ✓", "Scene 2", "Run 1–2"…): locked, current or done. It scrolls horizontally on phones. Tap any unlocked tab to jump to it.

### 5.8 Performance (was final recital)

- **v3 change:** available any time from the gear (it doubles as a quick test of how well the user knows the script), and offered on the curtain call.
- Every word is covered. The user recites out loud and presses **Space** (or taps a large "Next word" button) to uncover the script word by word, in order. Tapping a specific word still uncovers it out of order.
- A timer runs; at the end the time is compared with the estimated speaking time.
- With the mic on, see 6.8.

### 5.9 Game layer

- **Applause:** +10 per rehearsal completed, +5 bonus with zero prompts, +50 when a script becomes show-ready, +20 per performance. Shown as a floating "+15 👏".
- **Rehearsal streak:** a day counts if at least one rehearsal was completed. If the user rehearsed yesterday but not yet today, a gentle nudge: "Keep your streak going!"
- **Clean run:** consecutive rehearsals with no prompts show "Clean run ×3".
- Light and encouraging. No punishing messages, no notifications.

### 5.10 Sound

Short synthesized sounds (listed in 8.9). Sound toggle in the gear, **off by default** (the user is reading aloud and may be in a quiet place). Remember the choice.

### 5.11 Keyboard shortcuts

- `→` or `Enter`: next rehearsal / continue
- `←`: previous rehearsal
- `Space`: next word in the performance
- `H`: cue on the first covered word that hasn't had one yet (in reading order)
- `M`: mic on/off (new)
- `Esc`: close modals and sheets

Shortcuts are disabled while typing in a text field. A small "?" button lists them.

### 5.12 Persistence and backup

See 7.3.

---

## 6. Voice practice

### 6.1 How it fits together

```
microphone → engine → words heard → follower → coach → screen + report → struggle memory
```

- **Engine** (`js/voice/engine.js`): turns speech into words, using the browser's built-in Web Speech API.
- **Matcher** (`match.js`): decides whether a heard word and a script word are "the same word".
- **Follower** (`follower.js`): keeps track of where the user is in the script and what happened to each word.
- **Coach** (`coach.js`): connects all of this to the rehearsal and performance screens (uncovering, automatic cues and prompts, report).

### 6.2 Speech engine

- Uses `window.SpeechRecognition || window.webkitSpeechRecognition`, with `continuous = true`, `interimResults = true` and `lang` taken from the script's language (`en-US` or `fr-FR`).
- In Chrome and Edge the audio is sent to Google's or Microsoft's speech service, so it needs an internet connection; Safari uses Apple's. The user is told (6.13).
- Browsers end recognition after a silence or after about a minute: while the mic is on, the engine **restarts automatically**, with a short back-off if it keeps failing.
- It gives the coach the words heard, each marked **interim** (may still change) or **final**, with the time each word was **first seen**. The API gives no timing per word, so "first seen" is our approximation.
- Errors:
  - `not-allowed` / `service-not-allowed` (mic refused): turn voice off, explain how to allow the mic.
  - `audio-capture` (no microphone): explain.
  - `network`: "Voice needs an internet connection in this browser."
  - `language-not-supported`: explain, suggest another browser.
  - `no-speech`, `aborted`: restart quietly.
- **Optional browser extras.** Feature-detect them and never depend on them; check the current MDN / Chrome documentation when building:
  - *Contextual biasing* (telling the recognizer which phrases to expect): pass the script's unusual words (names, jargon).
  - *On-device recognition*: offer it as **Private mode**, which keeps audio on the device and works offline. Built in M4 on `SpeechRecognition.available()` / `install()` and `processLocally`: the language's speech model is checked first and downloaded on a tap if needed (browsers only allow the download right after a tap). If the model is missing, the mic stays off with a message: Private mode never falls back to the online service on its own.
- **Swappable.** The rest of the app only uses `start()`, `stop()`, `supported` and the words / state / error events, so an offline engine (for example Vosk running in the browser) can be added later without changing anything else. Out of scope for v3.

### 6.3 Matching words (`match.js`)

Normalize both the script word (its core, without the surrounding punctuation) and the heard word:

- Lowercase; remove accents (`é` → `e`); remove apostrophes and hyphens (`l'histoire` → `lhistoire`, `well-known` → `wellknown`).
- English contractions: expand a small table on both sides (`don't` → `do not`, `it's` → `it is`, `we're` → `we are`, …), so one script word can match two heard words and the reverse. Also let a script word match two heard words joined together (`well known` = `well-known`), and the reverse.
- Numbers: heard digits match script digits with the same value. When the script writes a number in words (`twenty`, `vingt`), any heard digits at that point are accepted (lenient: no number-word parsing in v3).

Two words are **the same** if their normalized forms are equal or, for words of 4+ letters, their similarity is at least `FUZZY_MIN = 0.75` (similarity = 1 − edit distance ÷ length of the longer word). Words of 1–3 letters must match exactly: short words are too easy to confuse.

### 6.4 Following along (`follower.js`, live)

State: a **cursor** on the next expected word of the current unit, and a result per word.

For each new heard word:

1. Compare it with the script words from the cursor to `cursor + WINDOW − 1` (`WINDOW = 6`), nearest first.
2. **Match at the cursor:** that word is **said**; the cursor moves on.
3. **Match further ahead:** the words in between were not said. If unmatched heard words came in since the last match, pair them one-to-one with the first of those words, which become **wrong** (a different word was said); the rest become **skipped**. The matched word is **said** and the cursor moves past it.
4. **No match:** an extra word (a filler, a recognition error, or a wrong word in progress). Keep it for step 3.
5. **Same as the word just said** (the user started again): count a **hesitation** on that word.
6. **Re-sync:** after `RESYNC_RUN = 3` unmatched words in a row, look for the last 3 heard words as a sequence anywhere in the unit. If it appears exactly once, move the cursor there (the user jumped back to re-read, or ahead). Jumping back marks nothing; jumping ahead marks the jumped-over words **skipped**.

**Added while building M2** (found by testing; see the comments in `follower.js`):

- **Little words** (stop words, or 1–2 letters) only count as a match further ahead if the next heard word follows them in the script, since they appear everywhere.
- **Repeat** (step 5) only counts when nothing else was heard since the word just said.
- **Looking back:** before marking words skipped, check whether the heard words just before match the script words just before the target (the user re-read a sentence, then went on from where they were).
- **First attempt counts:** a word marked wrong keeps that result if the user goes back and says it right. A word marked skipped becomes said if the user goes back and says it.
- **Numbers in words** next to each other ("one hundred and five") form one unit, never across punctuation.
- The **final alignment** (6.5) uses as anchors the longest chain of live matches that moves forward in both the reading and the script, ignoring re-reads.

**Timing.** Each script word gets the time it was matched (the heard word's "first seen" time). The gap since the previous matched word is its pause. A pause longer than `max(HESITATION_MS = 2500, 3 × the median pause of this reading)` before a covered word means **hesitated**.

**Interim and final words.**

- Final words update the real follower state, and only they produce results.
- Interim words run through a temporary copy of the follower, only to move the cursor smoothly and to uncover a covered word early when it's an **exact** match. If the final result later disagrees, the word stays uncovered; the final alignment (6.5) decides what is recorded.

**Results** are recorded for covered words only, since that's where recall happens: **said**, **said with cue**, **prompted** (cue then prompt, tapped or given by the coach), **wrong**, **skipped**, **hesitated** (can be combined with said). Visible words are followed but get no result. Words after the point where the user stopped are **not read** and get no result either.

### 6.5 Final alignment (end of each rehearsal)

The live follower is greedy and can be fooled. When the rehearsal ends, re-align properly:

- Align all final heard words with the script words of the unit using a word-level edit distance: match = 0 (using 6.3), substitution = 1, insertion = 1, deletion = 1. Read the result: match → said, substitution → wrong, deletion → skipped.
- To stay fast on long scripts, use the live follower's matches as anchors and only run the alignment between two consecutive anchors.
- These results replace the live ones in the report and the struggle memory.

Unit tests must cover: a perfect reading; a skipped word; a skipped sentence; a wrong word; filler words inserted; a repeated word; a restart from the previous sentence; numbers (digits vs words); English contractions; accents; French elisions (`l'`, `d'`, `qu'`); hyphenated words; a long word slightly mis-recognized (fuzzy match); the same phrase appearing twice in the script (re-sync must not jump to the wrong one).

### 6.6 Rehearsal screen with voice

- **Mic button** in the action bar (shortcut `M`). States: off, listening (green, with a soft pulsing ring and a small level meter, 8.7), reconnecting, and unavailable (button hidden). `aria-pressed` follows the state. The browser gives no audio level, so the meter moves only while words are coming in.
- **First use:** a one-time sheet explaining what happens and where the audio goes (6.13), then the browser's microphone permission prompt.
- **Follow-along cursor:** a green text caret before the next expected word; the script scrolls to keep it in view (no smooth scrolling under reduced motion). Can be turned off.
- Visible words get no special style when said, to keep the script calm to read.
- **Covered word said** → the bar fades and the word shows in the **said** style (8.6). It doesn't count as a prompt.
- **Stuck on a covered word** (no new word heard for `STALL_MS`, 3 s by default) → the coach gives the **cue** (if cues are on); after another `STALL_MS`, the **prompt**. They count exactly like tapped ones (0.5 and 1; in challenge mode the prompt uses one of the 3). Setting: off, 2 s, 3 s, 5 s.
- **Covered word wrong or skipped** → once the cursor has moved past it, the word is revealed in the **missed** style, so the user sees right away what they got wrong. It is covered again at the next rehearsal.
- Tapping covered words still works with the mic on.
- **End of the unit** (cursor past the last word) → after ~1 s, rehearsal complete opens with the report.
- **Next rehearsal pressed before the end** → the report covers what was read; the rest is "not read".
- The mic turns off when the user leaves the screen, hides the tab, or after 2 minutes without speech. Leaving the screen discards the current rehearsal's voice results.
- Read-through with the mic on: the cursor follows along (good practice), but nothing is recorded since no word is covered. At its end, Rehearsal 1 starts on its own, as if Next had been pressed.
- **One reading per rehearsal (M4).** The mic comes back on its own at each new rehearsal, and when a script is opened, if voice was on; it follows from the unit's first word. Previous, Repeat this rehearsal, Start over and changing scene start a new reading from the first word too. Closing rehearsal complete without choosing reads the same rehearsal again.
- No cue or prompt is given while a window is open.
- A **clean run** with the mic also needs no missed words.
- Voice results stay temporary until the struggle memory (M5).

### 6.7 Voice report and suggested rating

Shown on rehearsal complete when the mic was used:

- **Recall:** covered words said ÷ covered words read, e.g. "18 / 20 covered words". Said with cue counts half.
- **Tricky words:** up to 5 chips (prompted, wrong, skipped or hesitated words), worst first. Three or more missed words in a row (a skipped sentence, visible words included) show as one phrase from where the user lost the thread: "On average we…". Tapping a chip fades the sheet for a moment and makes the word glow in the script.
- **Pace:** words per minute, compared with the 130 wpm target.
- **Suggested rating, pre-selected:**
  - Easy: recall ≥ 95% and no prompts.
  - Hard: recall < 80%, or prompts on more than 20% of covered words.
  - Good: otherwise.

The suggested button has a small "Suggested" label. Without the mic, a rating is still suggested from the prompts (5.4): Hard if more than 20% of covered words were prompted, otherwise Good. The final rehearsal of a unit has no rating: with the mic, a short review shows the report, with Continue or Repeat this rehearsal.

The user can change the rating; Enter confirms. Keep all voice constants (`FUZZY_MIN`, `WINDOW`, `RESYNC_RUN`, `HESITATION_MS`, `STALL_MS`, rating thresholds) together at the top of their modules, so they're easy to tune after testing on real scripts.

### 6.8 Performance with voice

- If voice is available and the user had it on last time, the mic starts on.
- Words uncover in order as they're said (said style). Space and "Next word" still work: with the mic off they check the next word as in v2; with the mic on they give the next covered word, which counts as a prompt (so does tapping a covered word).
- Stuck → cue, then prompt, as in 6.6. Wrong or skipped → missed style.
- At the end: time vs target, recall, tricky words, +20 applause.
- Every word is covered in a performance, so the whole performance feeds the struggle memory.

### 6.9 Struggle memory

Each script keeps a **struggle score** per word, from 0 (fine) to 1 (always a problem). After each rehearsal or performance, it is updated for every **covered word that was read**:

```
event = 1     if prompted, wrong or skipped
        0.5   if said with cue, or hesitated
        0     if said cleanly
score = 0.7 × score + 0.3 × event      (recent rehearsals count more, so old trouble fades)
```

- Without voice, tapped cues and prompts still update it (as event 0.5 and 1; words not tapped count as 0), so it works for every user.
- A **weak spot** is a word with a score of at least 0.4 that has been tested at least twice.
- Used by:
  - **Director's notes:** a toggle (in the gear and on rehearsal complete) that shows highlighter marks behind words, in three intensities by score, with a small legend.
  - The **Weak spots first** hiding style (5.2).
  - The "**3 weak spots**" line on library cards.
- Stored compactly, only for words with data: `{ "<word index>": [score, timesTested] }`.
- Reset when the script is edited (word positions change). Included in export/import.

### 6.10 Language

- Per-script setting `lang`: `auto` (default), `en-US` or `fr-FR`.
- Auto counts English vs French stop words in the script; a tie means English.
- Used by the speech engine, the stop-word lists (hiding styles) and the matcher (contractions).
- Other languages are out of scope for v3, but adding one should only need a stop-word list and a language code.

### 6.11 Voice settings (in the gear)

- Voice practice on/off (remembered).
- Prompt me when I'm stuck: off / 2 s / 3 s (default) / 5 s.
- Follow-along cursor: on (default) / off.
- Private mode (on-device recognition): only shown if the browser supports it (6.2). Turning it on checks the speech model for the script's language and downloads it if needed.

### 6.12 When voice isn't available

- No Web Speech API (Firefox, some in-app browsers): no mic button; the gear says "Voice practice works in Chrome, Edge and Safari."
- Mic refused: a toast with short help on allowing it again in the browser's site settings; voice turns off.
- Offline: "Voice needs an internet connection in this browser" (unless Private mode is on).
- No microphone, language not supported, Private mode without its speech model: a toast says what happened and what to do; the mic stays off.
- In every case the rest of the app works as in v2.

### 6.13 Privacy

- The app never records, stores or uploads audio. It only keeps word results, in the browser.
- The first-use sheet says, in plain words: "To turn your voice into text, your browser sends the audio to its speech service (Google in Chrome, Microsoft in Edge, Apple in Safari). Memorizer itself never records or keeps any audio."
- The mic is only on while the mic button shows it, and turns off as described in 6.6.

---

## 7. Web app: hosting, install, data

### 7.1 Hosting

- The repository is already on GitHub (`theoszpn/Memorizer`). Publish it with **GitHub Pages** from the `main` branch (root folder): free HTTPS at `https://theoszpn.github.io/Memorizer/`, updated on every push.
- On a free GitHub account, Pages needs the repository to be **public**. That's fine: the code is public, but the scripts users paste stay in their own browser and are never in the repository.
- All paths must be **relative**: the site lives under `/Memorizer/`, not at the root of the domain.

### 7.2 Installable app (PWA)

- `manifest.webmanifest`: name, short name, `start_url: "./"`, `display: "standalone"`, theme and background colors from the palette (8.3), icons 192 and 512 px plus a maskable 512 px, and an `apple-touch-icon` (180 px) for iPhone.
- `sw.js` service worker: caches all app files on install under a versioned cache name (e.g. `memorizer-v3.0.0`, bumped at every release), serves them cache-first, and deletes old caches on activate. When a new version is waiting, show a toast: "New version available · Reload".
- Result: the app works offline after the first visit (except voice in browsers that need the network) and can be installed on the home screen or desktop.

### 7.3 Data

`localStorage` key `memorizer.v3`:

```
data = {
  version: 3,
  xp,                                   // shown as "applause"
  streak: { count, lastDay },
  prefs: { sound, theme, voice: { enabled, stallMs, cursor, privateMode, noticeSeen } },
  session: { screen, textId },
  texts: [{ id, title, content, lang, createdAt, lastPracticed, settings, progress, stats }]
}
stats = { "<word index>": [score, timesTested] }
```

`progress` and its units are as in v2 (see the comment block in the "DATA & STORAGE" section of the v2 code). Voice results for the rehearsal in progress live in memory only and are not saved.

- **Migration:** on load, if `memorizer.v3` is missing but `gapMemorizer.v2` exists on the same site, convert it. **Import** accepts both v2 and v3 backup files, validates them, and converts v2.
- **Moving existing data:** the hosted site doesn't share storage with the old file on the desktop, so its scripts won't appear by themselves. Export a backup from the old v2 file and import it into the web app once. The empty library points this out (4.1).
- **Export** downloads a JSON backup of everything, struggle memory included.

---

## 8. Visual identity: quiet and focused

### 8.1 Concept

Calm and plain, in the spirit of Apple's and Notion's apps: lots of white space, the device's own fonts, thin dividers, soft fills instead of outlines, and one accent color, a quiet green. The script is the star: it reads like a clean page of text. The theatre words of section 3 stay as the app's voice, but the look itself is not themed: no mascot, no props, no cartoon effects.

(History: a first "rehearsal room" draft, with masking tape, ticket stubs, hard shadows and Memo the elephant, was judged too cartoony. The second draft, described here, was approved; see 8.10.)

### 8.2 What must go

- v2 leftovers: the Duolingo-like colors (bright green, sky blue `#1CB0F6`, red `#FF4B4B`, yellow `#FFC800`, on white with `#E5E5E5` borders), Nunito, uppercase letter-spaced button labels, 3D buttons with a thick bottom edge, grey pills with a bottom shadow for hidden words, hearts, the flame streak, circular lesson-path nodes.
- Memo the elephant everywhere (mascot, speech bubbles, the elephant app icon), confetti, floating "+XP", and emoji used as icons on buttons.

### 8.3 Palette

All colors are CSS custom properties in `css/tokens.css`. Two themes, following `prefers-color-scheme`, with a manual choice (auto / light / dark). Every text pair passes WCAG AA (4.5:1).

| Token | Role | Light | Dark |
|---|---|---|---|
| `--bg` | App background (a faint green-grey) | `#F7F8F7` | `#151816` |
| `--surface` | Script page, lists, sheets | `#FFFFFF` | `#1C201E` |
| `--fill` | Secondary buttons, segmented control, tracks | `#EFF1EF` | `#272C29` |
| `--text` | Text | `#1C201E` | `#E8ECE9` |
| `--muted` | Secondary text | `#68706A` | `#9CA49E` |
| `--hairline` | Dividers, field borders | text at 10% | text at 9% |
| `--accent` | Primary button fill, finished ring | `#2F7A55` | `#2F7A55` |
| `--accent-text` | Green as text or line: progress, said words, caret, links | `#2F7A55` | `#7BC9A0` |
| `--accent-soft` | Soft green background (tags, mic on) | `#E6F1EA` | green at 13% |
| `--cover` | Covered word | `#E1E6E2` | `#313733` |
| `--warn` / `--warn-bg` | Prompted | `#8A5A00` / `#FBF0D9` | `#E6B65C` / yellow at 15% |
| `--miss` / `--miss-bg` | Missed, danger | `#B83A2E` / `#FCE9E6` | `#F0907F` / red at 16% |

Green is used sparingly: the primary button, the progress line, said words, the caret, the mic when it's on, and "Show-ready". Everything else is white and grey.

### 8.4 Typography

- **Interface:** the device's own font, so the app feels native: San Francisco on Apple devices, Segoe UI on Windows, Roboto on Android (`-apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", Roboto, system-ui, sans-serif`). Large screen titles are bold with slightly tight letter spacing; buttons and labels are in sentence case.
- **Script:** the device's reading serif (`ui-serif, Charter, "Iowan Old Style", "Sitka Text", Georgia, "Noto Serif", serif`): New York or Charter on Apple, Sitka or Georgia on Windows. 21–23px, line height about 1.75, at most about 70 characters per line. The editor's text area uses it too.
- **No font files:** nothing to download or host, and it works offline. (The author chose this over bundling Literata.)

### 8.5 Buttons, lists and controls

- **Buttons:** 44px tall, 10px corners, no outline and no shadow. Primary: green fill, white label. Secondary: grey fill. Danger: red label on the grey fill. Text buttons: green label, no fill. Pressed: scales down slightly. Disabled: 40% opacity.
- **Grouped lists** (library, settings, editor, results): one white rounded block, rows separated by thin lines inset from the left, as in Apple's Settings.
- **Tags:** small labels on a soft background with no outline, as in Notion: language (EN / FR), "Show-ready" (green), "3 weak spots" (red), prompts used, clean run, prompts left.
- **Progress:** a 3px green line under the top bar.
- **Running order:** a segmented control (grey track, white selected segment) that scrolls sideways on phones. Done units have a green check; locked ones a lock and lower opacity.
- **Sheets:** modals are white sheets, from the bottom on phones, with a soft shadow.
- **Icons:** simple line icons drawn in inline SVG with a 2px stroke (`js/ui/icons.js`). No emoji on buttons.
- Touch targets of at least 44px.

### 8.6 Words in the script

Every state must differ by more than color (section 9):

| State | Look |
|---|---|
| Covered | A soft grey rounded bar, the width of the word |
| Covered, hover or focus | The bar darkens; focus ring |
| Newly covered | The bars grow in from the left, one after another |
| Cue | The first letter shows on the bar, in grey |
| Prompted | Revealed on a pale yellow background, with a dotted underline |
| Checked in the performance (Space) | Revealed, with a faint grey underline |
| Said (voice) | Green, with a thin underline |
| Missed (voice) | Pale red background, wavy red underline |
| Follow-along cursor | A blinking green text caret just before the word to say next |
| Director's notes | A pale background from yellow to red by struggle score |

### 8.7 Motion

Short (150–300ms), smoothly eased, never bouncy, and **disabled under `prefers-reduced-motion`**. No animation library.

- Bars grow in when words get covered, and fade when words are uncovered.
- Screens fade in; the progress line grows; buttons press in slightly.
- Mic on: a soft pulsing ring around the button and a small level meter next to "Listening".
- No confetti and no floating points: the applause earned shows in the completion sheet (and as a quiet note after a read-through).

### 8.8 App icon

A green rounded square with three white lines of text, one word covered by a pale green bar. Drawn by `tools/icon.html`; the PNG files in `icons/` are screenshots of it (see `tools/README.md`).

### 8.9 Sound

Off by default, synthesized, soft sine tones: cue (a light tick), prompt (a soft tick), rehearsal complete (a two-note chord), out of prompts (a low note), curtain call (three rising notes).

### 8.10 Mockup first

Done. `mockup/index.html` (second draft) was approved by the author on 2026-12-14 and stays in the repository as the reference for the look. It is not part of the app.

---

## 9. Accessibility

- Visible focus rings on every interactive element.
- Covered words have an `aria-label` ("Covered word, press for a cue" / "…press to reveal"). `aria-live` on the rehearsal number and progress.
- Voice: the mic button has a clear label and `aria-pressed`; voice state changes are announced politely ("Listening", "Mic off"); individual words are **not** announced.
- Color is never the only signal (8.6 table; prompts left show a number).
- Full keyboard operation. Voice is never required.
- Reduced motion is respected everywhere.

---

## 10. Out of scope for v3

- Accounts, cloud sync, sharing (a free backend could be added later if needed).
- Any server, paid speech service or API key.
- An offline speech engine such as Vosk (the engine is designed so it can be added later).
- Recording, storing or uploading audio.
- Pronunciation or accent scoring: the app checks words, not how they sound.
- Languages other than English and French.
- AI features, push notifications.

---

## 11. Acceptance criteria

Carried over from v2 (with v3 names):

1. Scripts can be created, edited, renamed and deleted, and are kept after reload; the library shows progress per script.
2. Next rehearsal covers `round(N × p%)` new words (min 1) following the hiding style; covered words stay covered; punctuation and line breaks are preserved.
3. Cues and prompts work and are counted, and prompted words are covered again at the next rehearsal.
4. Previous rehearsal restores the exact previous covered set and is disabled at the read-through.
5. Self-rating adjusts the step when adaptive difficulty is on, and "Repeat this rehearsal" works.
6. Challenge mode works as described and never deletes progress.
7. Scenes mode splits the script, shows the running order and chains scenes up to the whole script.
8. The performance uncovers words in order with Space and shows the timer.
9. Applause, streak and clean run update correctly and persist.
10. Export produces a JSON file; import restores it after validation.

Web app:

11. Runs from a local static server and from GitHub Pages over HTTPS, with no console errors.
12. Installable (Chrome on desktop and Android, Safari on iPhone via "Add to Home Screen"), and works offline after the first visit (voice aside).
13. A v2 backup file imports correctly.
14. Publishing a new version shows the "New version available" toast.

Voice:

15. In Chrome and Edge on desktop, with a ~200-word English script and a ~200-word French script and the mic on:
    - the cursor follows the reading;
    - covered words said correctly uncover in the said style;
    - skipping a sentence on purpose marks its covered words as missed;
    - staying silent 3 s on a covered word gives the cue, then the prompt;
    - the report appears at the end with a suggested rating the user can change.
16. In Firefox: no mic button, everything else works.
17. Mic refused or offline: a clear message, voice off, the app still usable.
18. The mic turns off when leaving the screen, hiding the tab, or after 2 minutes of silence.
19. All unit tests in `tests/index.html` pass, including the alignment cases in 6.5.

Struggle memory:

20. Scores update after each rehearsal (with and without voice), persist, show as Director's notes, drive "Weak spots first" and appear on library cards; they reset when the script is edited.

Identity:

21. Nothing listed in 8.2 remains; both themes follow 8.3–8.8; the author approved the mockup (8.10).
22. Animations are disabled under reduced motion; sound is off by default.

Performance:

23. Smooth on a phone-width screen and with a 3,000-word script, including with the mic on.

---

## 12. Open questions (defaults used until decided)

- **App name:** keep "Memorizer" (default), or pick a name that fits the rehearsal theme?
- **Points:** call them "Applause 👏" (default) or keep "XP"?
- **Repository visibility:** GitHub Pages needs a public repository on a free account (default: make it public).

---

## 13. How to work (notes for Claude Code)

The author is learning to run software projects with Claude Code, so:

1. **Plan first.** Read this whole spec and the current `index.html`, then propose a short plan for the milestone and flag any ambiguity or anything you would change before writing code.
2. **Build in milestones** and pause after each one so the author can test in the browser:
   - **M1: Web app foundation.** First split `index.html` into the modules of 2.2 as a **pure refactor**: same behaviour and same look as v2, checked before going further (keep the v2 font link until M3). Then: local server and `.claude/launch.json`, the `memorizer.v3` storage key with migration and v2 import, the PWA (manifest, service worker, icons), and GitHub Pages. Done when the v2 app runs identically at the GitHub Pages address, installs, and works offline.
   - **M2: Voice spike in the performance.** Engine, matcher, follower, final alignment, the tests page, the per-script language setting, and voice in the performance only (5.8 makes it reachable from the gear). The author tries it on their real scripts in English and French, and the constants (6.3–6.7) get tuned from that.
   - **M3: New identity.** Mockup (8.10), the author's approval (second draft), then tokens, components, word states, running order, removing Memo with a new app icon, the new vocabulary, animations and sounds.
   - **M4: Voice in rehearsals.** Mic button, first-use sheet, follow-along cursor, auto-uncovering, stuck → cue → prompt, missed style, voice report and suggested rating, voice settings, errors and fallbacks.
   - **M5: Struggle memory.** Scores, Director's notes, "Weak spots first", weak spots on library cards, reset on edit, export/import.
   - **M6: Polish.** Accessibility, voice on Safari (iPhone) and Chrome (Android), performance with a 3,000-word script and the mic on, then go through section 11 and report what passes.
3. **Use git.** Commit at the end of each milestone once the author has tested it. The author decides when to push.
4. **Keep the code readable**, with comments on non-obvious logic (especially the follower and the alignment), and briefly explain key decisions as you go.
5. **Test it yourself** in a browser where possible before handing a milestone back. For voice, feed the coach fake engine events.
