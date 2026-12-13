/* Installable app: registers the service worker (sw.js) and offers a reload
   when a new version of the app has been downloaded in the background. */

import { $ } from './ui/common.js';

let userAskedReload = false;

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // The new version took over (after the user clicked "Reload"): reload the page once to use it
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (userAskedReload) { userAskedReload = false; location.reload(); }
  });

  navigator.serviceWorker.register('sw.js').then(reg => {
    // A new version may already be waiting from an earlier visit
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => {
        // "installed" while an older version runs the page = an update is ready.
        // (On the very first visit there is no older version, so nothing to offer.)
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
      });
    });
  }).catch(() => { /* not available here: the app still works, just not offline */ });
}

// A toast that stays until clicked, unlike the usual 2-second ones
function offerUpdate(worker) {
  if ($('.toast.update')) return;
  const el = document.createElement('div');
  el.className = 'toast update';
  el.innerHTML = 'New version available · <button type="button">Reload</button>';
  el.querySelector('button').onclick = () => { userAskedReload = true; worker.postMessage('skipWaiting'); };
  $('#toast-root').appendChild(el);
}
