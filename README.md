# Gap Memorizer

Learn a script by heart, one rehearsal at a time: each rehearsal covers a few more words until you can say it all from memory. A static web app: HTML, CSS and plain JavaScript, with no build step and no server code.

**Look (M3):** calm and plain, in the spirit of Apple and Notion, with a quiet green accent. It uses the device's own fonts (a serif for the script), so nothing is downloaded. The approved mockup is in `mockup/` (reference only, not part of the app).

**Voice practice:** in a rehearsal, tap the mic button (or press `M`) and read aloud. A green caret follows along, and the covered words you say uncover themselves. If you're stuck for 3 seconds you get the first letter, then the whole word; words you get wrong or skip show in red once you've passed them. At the end of the reading, rehearsal complete shows how many covered words you recalled, which ones were tricky and your pace, with a suggested rating. The mic comes back on its own at the next rehearsal. The same works in the **Performance** (settings button → Give the performance). The settings sheet has the voice options: when to help, the caret, and Private mode where the browser can recognize speech on the device. Voice works in Chrome and Edge (and Safari, best effort), not in Firefox. Each script has a language setting (Auto, English, Français) in its editor.

- [SPEC.md](SPEC.md): the full specification (v3) and its milestones.
- [SPEC-v2.md](SPEC-v2.md): the previous version, kept for history.

## Run it locally

The app has to be served by a small local web server. Double-clicking `index.html` won't work: browsers block JavaScript modules (and, later, the microphone) on files opened that way.

From this folder, in PowerShell:

```powershell
python -m http.server 5173 --bind 127.0.0.1
```

Then open <http://localhost:5173>. VS Code's Live Server extension works too. Claude Code can start the server itself from `.claude/launch.json`.

On `localhost` the app always loads your latest edits; the offline cache is only used if the server is down.

## Tests

With the server running, open <http://localhost:5173/tests/>. It runs the unit tests for the logic modules (including the word matching and the follower) and lists what passes and fails.

**Trying voice without a microphone:** open <http://localhost:5173/tests/voice-sim.html>. It's the real app with a pretend speech recognizer. Open a rehearsal or a performance, turn on the mic, then type in the browser console (F12), for example:

```js
fakeSpeech.say('good morning everyone today I want to talk')
```

`tests/fake-speech.js` lists the other commands (silence, errors). Add `?nospeech` to the address to see the app as in a browser without voice (like Firefox), or `?local=downloadable` (or `available`, `unavailable`) for a browser with on-device recognition, to try Private mode.

## Publish on GitHub Pages

One-time setup:

1. Push the `main` branch to GitHub.
2. On GitHub, open the repository's **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and click **Save**.
3. On a free GitHub account, Pages only works for **public** repositories. The scripts people paste into the app stay in their own browser; they are never part of the repository.

About a minute later the app is live at <https://theoszpn.github.io/Memorizer/>. Every push to `main` updates it.

**For each release:** change `VERSION` at the top of `sw.js`, so installed copies of the app download the new files and offer to reload.

## Install it as an app

- **Chrome or Edge on a computer:** the install icon at the right of the address bar.
- **Android (Chrome):** menu ⋮ → **Install app** (or **Add to home screen**).
- **iPhone (Safari):** Share → **Add to Home Screen**.

After the first visit it works offline.

## Bring your texts over from the old version

Each website keeps its own saved data, so scripts from the old single-file version don't appear here by themselves. In the old version click **Export backup**, then in this one click **Import backup** and pick that file.

## Project structure

```
index.html              page shell
manifest.webmanifest    install info (name, icons, colors)
sw.js                   service worker: offline cache and updates
css/                    tokens.css (colors, fonts), components.css, screens.css
js/                     main.js (startup), pwa.js, and the logic modules:
                        config, helpers, store (saved data), session, text, levels, game
js/ui/                  one module per screen, plus shared UI (common, controls, effects, icons,
                        voice: the mic button, status line and report shared by rehearsals and the performance)
js/voice/               voice practice: engine (speech recognition), match (word matching),
                        follower (where the reader is, and the final check), coach (connects them to a screen),
                        report (recall, tricky words, pace and the suggested rating)
icons/                  app-install icons, made with tools/icon.html
tests/                  unit tests, run in the browser, and the voice simulator
tools/                  development helpers (not part of the app)
```
