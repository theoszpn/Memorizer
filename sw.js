/* Service worker: makes the app work offline and installable.
   - On install it saves ("precaches") every file of the app in a cache named after VERSION.
   - Then it answers the app's requests from that cache first: fast, and it works offline.
   - On localhost it asks the network first instead, so your edits show up on a normal reload.
   - Requests to other sites are left to the browser.

   When you release a new version: bump VERSION. Browsers then download the new files in the
   background and the app shows "New version available · Reload".
   When you add a file to the app: add it to FILES too. */

const VERSION = 'memorizer-v3.0.0-m4';

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/components.css',
  'css/screens.css',
  'js/main.js',
  'js/pwa.js',
  'js/config.js',
  'js/helpers.js',
  'js/store.js',
  'js/session.js',
  'js/text.js',
  'js/levels.js',
  'js/game.js',
  'js/ui/common.js',
  'js/ui/effects.js',
  'js/ui/icons.js',
  'js/ui/controls.js',
  'js/ui/library.js',
  'js/ui/editor.js',
  'js/ui/rehearsal.js',
  'js/ui/curtain.js',
  'js/ui/performance.js',
  'js/ui/voice.js',
  'js/voice/engine.js',
  'js/voice/match.js',
  'js/voice/follower.js',
  'js/voice/coach.js',
  'js/voice/report.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
];

const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(FILES)));
});

// Once this version is in charge, delete the caches of older versions
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page sends this when the user clicks "Reload" on the update toast
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(DEV ? networkFirst(req) : cacheFirst(req));
});

async function cacheFirst(req) {
  const cached = await caches.match(req, { ignoreSearch: true });
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
  return res;
}

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
    return res;
  } catch (offline) {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    throw offline;
  }
}
