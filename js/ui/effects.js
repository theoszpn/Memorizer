/* Sound effects (SPEC 8.9): soft sine tones, synthesized with the Web Audio API (no audio files).
   Off by default; turned on in the rehearsal settings. */

import { data } from '../store.js';

let audioCtx = null;
// Each sound is a list of notes: [frequency in Hz, start in s, duration in s, volume]
const SOUNDS = {
  cue:     [[880, 0, .07, .06]],                                   // a light tick
  prompt:  [[660, 0, .09, .08]],                                   // a soft tick, a little lower
  done:    [[523, 0, .22, .09], [784, .09, .32, .08]],             // rehearsal complete: a two-note chord
  out:     [[220, 0, .25, .08]],                                   // out of prompts: a low note
  curtain: [[523, 0, .2, .08], [659, .12, .2, .08], [784, .24, .45, .08]], // curtain call: three rising notes
};
export function sound(name) {
  if (!data.prefs.sound || !SOUNDS[name]) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    for (const [freq, start, dur, vol] of SOUNDS[name]) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq, t0 + start);
      g.gain.setValueAtTime(.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(vol, t0 + start + .015);
      g.gain.exponentialRampToValueAtTime(.0001, t0 + start + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + start); o.stop(t0 + start + dur + .03);
    }
  } catch (e) { /* audio not available */ }
}
