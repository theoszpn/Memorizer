# Gap Memorizer

Learn a script by heart, one level at a time. A static web app: HTML, CSS and plain JavaScript, with no build step and no server code.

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

With the server running, open <http://localhost:5173/tests/>. It runs the unit tests for the logic modules and lists what passes and fails.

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

Each website keeps its own saved data, so texts from the old single-file version don't appear here by themselves. In the old version click **Export backup**, then in this one click **Import backup** and pick that file.

## Project structure

```
index.html              page shell
manifest.webmanifest    install info (name, icons, colors)
sw.js                   service worker: offline cache and updates
css/                    tokens.css (colors, fonts), components.css, screens.css
js/                     main.js (startup), pwa.js, and the logic modules:
                        config, helpers, store (saved data), session, text, levels, game
js/ui/                  one module per screen, plus shared UI (common, controls, effects, mascot)
icons/                  app-install icons, made with tools/icon.html
tests/                  unit tests, run in the browser
tools/                  development helpers (not part of the app)
```
