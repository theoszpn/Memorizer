/* Sound effects (synthesized) and confetti. */

import { pickRandom } from '../helpers.js';
import { data } from '../store.js';
import { $, reducedMotion } from './common.js';

// Sounds are synthesized (no audio files). Off by default.
let audioCtx = null;
const SOUNDS = {
  pop:     [[880, 0, .08, 'sine', .12], [1320, .03, .07, 'sine', .06]],
  hint:    [[660, 0, .06, 'triangle', .08]],
  chime:   [[523, 0, .16], [659, .1, .16], [784, .2, .28]],
  blip:    [[200, 0, .16, 'square', .05]],
  fanfare: [[523, 0, .16], [659, .13, .16], [784, .26, .16], [1047, .39, .5]],
};
export function sound(name) {
  if (!data.prefs.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    for (const [freq, start, dur, type = 'sine', vol = .15] of SOUNDS[name]) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0 + start);
      g.gain.setValueAtTime(.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(vol, t0 + start + .01);
      g.gain.exponentialRampToValueAtTime(.0001, t0 + start + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + start); o.stop(t0 + start + dur + .03);
    }
  } catch (e) { /* audio not available */ }
}

export function confetti() {
  if (reducedMotion.matches) return;
  const c = $('#confetti'), ctx = c.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const W = innerWidth, H = innerHeight;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
  const colors = ['#58CC2A', '#1CB0F6', '#FFC800', '#FF4B4B', '#FF9F1A', '#CE82FF'];
  const parts = Array.from({ length: 160 }, () => ({
    x: Math.random() * W, y: -20 - Math.random() * H * .4, vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 4,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, rot: Math.random() * 6, vr: (Math.random() - .5) * .3, color: pickRandom(colors),
  }));
  const start = performance.now();
  (function frame(now) {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += .06; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
    if (now - start < 3500) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
  })(start);
}
